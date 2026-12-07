mod embedder;
#[cfg(test)]
mod eval;
mod hybrid;
mod indexer;
mod keyword;
mod query;
mod vectors;

use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard};

use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Listener, Manager, State};

use crate::db;
use crate::error::{AppError, AppResult};
use crate::features::blocking;
use crate::features::sync::SYNC_EVENT;
pub use indexer::{IndexState, Indexer};
use keyword::{SearchHit, SearchRequest};

const MODELS_FOLDER: &str = "models";

#[derive(Deserialize)]
#[serde(tag = "state", rename = "synced")]
struct SyncFinished {
    added: usize,
}

pub struct SearchDb {
    conn: Mutex<Connection>,
    latest: AtomicU64,
}

impl SearchDb {
    fn begin(&self) -> u64 {
        self.latest.fetch_add(1, Ordering::SeqCst) + 1
    }

    fn still_latest(&self, mine: u64) -> AppResult<()> {
        if self.latest.load(Ordering::SeqCst) == mine {
            Ok(())
        } else {
            Err(AppError::Message("search replaced by a newer one".into()))
        }
    }

    fn conn(&self) -> AppResult<MutexGuard<'_, Connection>> {
        self.conn
            .lock()
            .map_err(|_| AppError::Message("search connection lock was poisoned".into()))
    }
}

pub fn start(app: &AppHandle, db_path: PathBuf, data_dir: &std::path::Path) -> AppResult<Indexer> {
    app.manage(SearchDb {
        conn: Mutex::new(db::connect(&db_path)?),
        latest: AtomicU64::new(0),
    });
    let indexer = Indexer::start(app.clone(), db_path, data_dir.join(MODELS_FOLDER))?;
    let handle = app.clone();
    app.listen(SYNC_EVENT, move |event| {
        if let Ok(SyncFinished { added }) = serde_json::from_str(event.payload())
            && added > 0
        {
            handle.state::<Indexer>().wake();
        }
    });
    Ok(indexer)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchResults {
    hits: Vec<SearchHit>,
    corrected: Option<String>,
}

#[tauri::command]
pub async fn search_messages(app: AppHandle, request: SearchRequest) -> AppResult<SearchResults> {
    let mine = app.state::<SearchDb>().begin();
    blocking(move || {
        let search = app.state::<SearchDb>();
        let prepared = query::prepare(&*search.conn()?, &request.query)?;
        let query_vector = if request.meaning && !prepared.sentence.is_empty() {
            search.still_latest(mine)?;
            app.state::<Indexer>().embed_query(&prepared.sentence).ok()
        } else {
            None
        };
        search.still_latest(mine)?;
        let hits = hybrid::search(
            &*search.conn()?,
            &request,
            &prepared,
            query_vector.as_deref(),
        )?;
        Ok(SearchResults {
            hits,
            corrected: prepared.corrected,
        })
    })
    .await
}

#[tauri::command]
pub fn search_index_state(indexer: State<'_, Indexer>) -> AppResult<IndexState> {
    indexer.state()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_connection;

    #[test]
    fn only_the_newest_search_may_continue() {
        let search = SearchDb {
            conn: Mutex::new(test_connection()),
            latest: AtomicU64::new(0),
        };
        let first = search.begin();
        assert!(search.still_latest(first).is_ok());
        let second = search.begin();
        assert!(search.still_latest(first).is_err());
        assert!(search.still_latest(second).is_ok());
    }
}
