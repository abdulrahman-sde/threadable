use std::path::PathBuf;
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex};

use rusqlite::Connection;
use serde::Serialize;
use tauri::{AppHandle, Emitter};

use super::copy::{avatar_owners, copy_new, save_avatars};
use super::whatsapp::{self, WhatsAppStatus};
use crate::clock::unix_now;
use crate::db;
use crate::error::{AppError, AppResult};

pub const EVENT: &str = "sync-state";

#[derive(Debug, Clone, Serialize)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum SyncState {
    Starting,
    NothingTracked,
    Idle {
        last_synced_at: Option<i64>,
        waiting: usize,
    },
    Syncing {
        done: usize,
        total: usize,
        current: Option<String>,
    },
    Synced {
        at: i64,
        added: usize,
    },
    Blocked {
        status: WhatsAppStatus,
    },
    Failed {
        message: String,
    },
}

enum Request {
    Sync,
    Recheck,
}

pub struct SyncWorker {
    requests: Sender<Request>,
    state: Arc<Mutex<SyncState>>,
}

impl SyncWorker {
    pub fn start(app: AppHandle, db_path: PathBuf, home: PathBuf) -> AppResult<Self> {
        let (requests, rx) = mpsc::channel();
        let state = Arc::new(Mutex::new(SyncState::Starting));
        let job = Job {
            app,
            db_path,
            home,
            state: Arc::clone(&state),
        };
        std::thread::Builder::new()
            .name("sync".into())
            .spawn(move || job.run_forever(&rx))?;
        Ok(Self { requests, state })
    }

    pub fn sync(&self) -> AppResult<()> {
        self.send(Request::Sync)
    }

    pub fn recheck(&self) -> AppResult<()> {
        self.send(Request::Recheck)
    }

    fn send(&self, request: Request) -> AppResult<()> {
        self.requests
            .send(request)
            .map_err(|_| AppError::Message("sync stopped".into()))
    }

    pub fn state(&self) -> AppResult<SyncState> {
        self.state
            .lock()
            .map(|s| s.clone())
            .map_err(|_| AppError::Message("sync state lock was poisoned".into()))
    }
}

struct Job {
    app: AppHandle,
    db_path: PathBuf,
    home: PathBuf,
    state: Arc<Mutex<SyncState>>,
}

impl Job {
    fn run_forever(&self, rx: &Receiver<Request>) {
        let mut request = Request::Recheck;
        loop {
            let result = match request {
                Request::Sync => self.sync(),
                Request::Recheck => self.resting_state(),
            };
            self.publish(result.unwrap_or_else(|e| SyncState::Failed {
                message: e.to_string(),
            }));
            request = match rx.recv() {
                Ok(next) => next,
                Err(_) => return,
            };
        }
    }

    fn publish(&self, next: SyncState) {
        if let Ok(mut state) = self.state.lock() {
            *state = next.clone();
        }
        let _ = self.app.emit(EVENT, next);
    }

    fn resting_state(&self) -> AppResult<SyncState> {
        let status = whatsapp::status(&self.home)?;
        if !matches!(status, WhatsAppStatus::Ready { .. }) {
            return Ok(SyncState::Blocked { status });
        }
        let ours = db::connect(&self.db_path)?;
        let (tracked, waiting, last_synced_at): (i64, i64, Option<i64>) = ours.query_row(
            "SELECT COUNT(*), COUNT(*) - COUNT(synced_at), MAX(synced_at) FROM chats WHERE tracked = 1",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )?;
        if tracked == 0 {
            return Ok(SyncState::NothingTracked);
        }
        Ok(SyncState::Idle {
            last_synced_at,
            waiting: usize::try_from(waiting).unwrap_or(0),
        })
    }

    fn sync(&self) -> AppResult<SyncState> {
        let status = whatsapp::status(&self.home)?;
        if !matches!(status, WhatsAppStatus::Ready { .. }) {
            return Ok(SyncState::Blocked { status });
        }
        let folder = whatsapp::folder(&self.home);
        let wa = whatsapp::open(&folder)
            .map_err(|_| AppError::Message("WhatsApp can't be read right now".into()))?;
        let with_contacts = whatsapp::attach_contacts(&wa, &folder);
        let mut ours = db::connect(&self.db_path)?;

        let tracked = tracked_chats(&ours)?;
        if tracked.is_empty() {
            return Ok(SyncState::NothingTracked);
        }

        let total = tracked.len();
        let mut added = 0;
        for (done, chat) in tracked.iter().enumerate() {
            self.publish(SyncState::Syncing {
                done,
                total,
                current: Some(chat.name.clone()),
            });
            let messages =
                whatsapp::chat_messages(&wa, &chat.wa_chat_id, chat.last_wa_id, with_contacts)?;
            let unread = whatsapp::unread_count(&wa, &chat.wa_chat_id)?;
            let owners = avatar_owners(&chat.wa_chat_id, &messages);
            let pictures = whatsapp::profile_pictures(&wa, &owners)?;
            let tx = ours.transaction()?;
            added += copy_new(&tx, chat.id, &messages)?;
            save_avatars(&tx, &owners, &pictures)?;
            tx.execute(
                "UPDATE chats SET unread = ?2, synced_at = ?3 WHERE id = ?1",
                rusqlite::params![chat.id, unread, unix_now()],
            )?;
            tx.commit()?;
        }
        Ok(SyncState::Synced {
            at: unix_now(),
            added,
        })
    }
}

struct TrackedChat {
    id: i64,
    wa_chat_id: String,
    name: String,
    last_wa_id: i64,
}

fn tracked_chats(conn: &Connection) -> AppResult<Vec<TrackedChat>> {
    let mut stmt = conn.prepare(
        "SELECT id, wa_chat_id, name, last_synced_wa_id FROM chats WHERE tracked = 1
         ORDER BY last_synced_wa_id = 0 DESC, name",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(TrackedChat {
            id: row.get(0)?,
            wa_chat_id: row.get(1)?,
            name: row.get(2)?,
            last_wa_id: row.get(3)?,
        })
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}
