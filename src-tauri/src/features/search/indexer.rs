use std::path::PathBuf;
use std::sync::mpsc::{self, Receiver, Sender};
use std::sync::{Arc, Mutex, MutexGuard};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use super::embedder::{self, Embedder};
use super::vectors;
use crate::db;
use crate::error::{AppError, AppResult};

pub const EVENT: &str = "search-index-state";
const CHUNK: usize = 4;

#[derive(Debug, Clone, Serialize)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum IndexState {
    Starting,
    LoadingModel,
    Indexing { done: usize, total: usize },
    Ready { messages: usize },
    Failed { message: String },
}

struct Shared {
    app: AppHandle,
    model_dir: PathBuf,
    model: Mutex<Option<Embedder>>,
    state: Mutex<IndexState>,
}

impl Shared {
    fn lock<T>(m: &Mutex<T>) -> AppResult<MutexGuard<'_, T>> {
        m.lock()
            .map_err(|_| AppError::Message("search index lock was poisoned".into()))
    }

    fn with_model<R>(&self, job: impl FnOnce(&mut Embedder) -> AppResult<R>) -> AppResult<R> {
        let mut slot = Self::lock(&self.model)?;
        if slot.is_none() {
            let before = self.state()?;
            self.publish(IndexState::LoadingModel);
            match Embedder::load(self.model_dir.clone()) {
                Ok(model) => {
                    *slot = Some(model);
                    self.publish(before);
                }
                Err(e) => {
                    self.publish(IndexState::Failed {
                        message: e.to_string(),
                    });
                    return Err(e);
                }
            }
        }
        match slot.as_mut() {
            Some(model) => job(model),
            None => Err(AppError::Message("search model not loaded".into())),
        }
    }

    fn state(&self) -> AppResult<IndexState> {
        Ok(Self::lock(&self.state)?.clone())
    }

    fn publish(&self, next: IndexState) {
        if let Ok(mut state) = self.state.lock() {
            *state = next.clone();
        }
        let _ = self.app.emit(EVENT, next);
    }
}

pub struct Indexer {
    wake: Sender<()>,
    shared: Arc<Shared>,
}

impl Indexer {
    pub fn start(app: AppHandle, db_path: PathBuf, model_dir: PathBuf) -> AppResult<Self> {
        let (wake, rx) = mpsc::channel();
        let shared = Arc::new(Shared {
            app,
            model_dir,
            model: Mutex::new(None),
            state: Mutex::new(IndexState::Starting),
        });
        let job = Job {
            db_path,
            shared: Arc::clone(&shared),
        };
        std::thread::Builder::new()
            .name("search-index".into())
            .spawn(move || job.run_forever(&rx))?;
        Ok(Self { wake, shared })
    }

    pub fn wake(&self) {
        let _ = self.wake.send(());
    }

    pub fn embed_query(&self, query: &str) -> AppResult<Vec<f32>> {
        self.shared.with_model(|model| model.embed_query(query))
    }

    pub fn state(&self) -> AppResult<IndexState> {
        self.shared.state()
    }
}

struct Job {
    db_path: PathBuf,
    shared: Arc<Shared>,
}

impl Job {
    fn run_forever(&self, rx: &Receiver<()>) {
        loop {
            let next = self.run().unwrap_or_else(|e| IndexState::Failed {
                message: e.to_string(),
            });
            self.shared.publish(next);
            if rx.recv().is_err() {
                return;
            }
            while rx.try_recv().is_ok() {}
        }
    }

    fn run(&self) -> AppResult<IndexState> {
        let conn = db::connect(&self.db_path)?;
        let total = embedder::count_pending(&conn)?;
        let mut done = 0;
        while done < total {
            self.shared.publish(IndexState::Indexing { done, total });
            let batch = embedder::next_pending(&conn, CHUNK)?;
            if batch.is_empty() {
                break;
            }
            let texts: Vec<String> = batch.iter().map(|p| p.passage.clone()).collect();
            let embedded = self.shared.with_model(|model| model.embed(&texts))?;
            let tx = conn.unchecked_transaction()?;
            for (p, v) in batch.iter().zip(embedded) {
                vectors::store(&tx, p.message_id, p.chat_id, &v)?;
            }
            tx.commit()?;
            done += batch.len();
        }
        let messages: i64 =
            conn.query_row("SELECT COUNT(*) FROM message_vectors", [], |r| r.get(0))?;
        Ok(IndexState::Ready {
            messages: usize::try_from(messages).unwrap_or(0),
        })
    }
}
