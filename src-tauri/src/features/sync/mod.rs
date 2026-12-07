mod choices;
mod copy;
mod protobuf;
mod whatsapp;
mod worker;

use std::path::PathBuf;

use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;

use crate::db::{self, Db, DbPath};
use crate::error::{AppError, AppResult};
use crate::features::blocking;
use choices::{ChatChoice, ChatChoiceInput};
pub use whatsapp::{WhatsAppStatus, folder as whatsapp_folder};
pub use worker::{EVENT as SYNC_EVENT, SyncState, SyncWorker};

pub fn start(app: &AppHandle, db_path: PathBuf) -> AppResult<SyncWorker> {
    SyncWorker::start(app.clone(), db_path, app.path().home_dir()?)
}

const FULL_DISK_ACCESS_SETTINGS: &str =
    "x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles";

#[tauri::command]
pub async fn whatsapp_status(app: AppHandle) -> AppResult<WhatsAppStatus> {
    let home = app.path().home_dir()?;
    blocking(move || whatsapp::status(&home)).await
}

#[tauri::command]
pub async fn list_whatsapp_chats(app: AppHandle) -> AppResult<Vec<ChatChoice>> {
    let folder = whatsapp::folder(&app.path().home_dir()?);
    blocking(move || {
        let wa = whatsapp::open(&folder)
            .map_err(|_| AppError::Message("WhatsApp can't be read right now".into()))?;
        let with_contacts = whatsapp::attach_contacts(&wa, &folder);
        let chats = whatsapp::list_chats(&wa, with_contacts)?;
        let db = app.state::<Db>();
        choices::merge(&*db.conn()?, chats)
    })
    .await
}

#[tauri::command]
pub async fn save_chat_choices(app: AppHandle, choices: Vec<ChatChoiceInput>) -> AppResult<usize> {
    let tracked = blocking({
        let app = app.clone();
        move || {
            let db = app.state::<Db>();
            choices::save(&mut *db.conn()?, &choices)
        }
    })
    .await?;
    app.state::<SyncWorker>().recheck()?;
    Ok(tracked)
}

#[tauri::command]
pub fn sync_now(worker: State<'_, SyncWorker>) -> AppResult<()> {
    worker.sync()
}

#[tauri::command]
pub async fn refresh_chat_media(app: AppHandle, chat_id: i64) -> AppResult<usize> {
    let home = app.path().home_dir()?;
    let db_path = app.state::<DbPath>().0.clone();
    blocking(move || {
        let folder = whatsapp::folder(&home);
        let wa = whatsapp::open(&folder)
            .map_err(|_| AppError::Message("WhatsApp can't be read right now".into()))?;
        let mut ours = db::connect(&db_path)?;
        let wa_chat_id: String = ours.query_row(
            "SELECT wa_chat_id FROM chats WHERE id = ?1",
            [chat_id],
            |r| r.get(0),
        )?;
        let messages = whatsapp::chat_messages(&wa, &wa_chat_id, 0, false)?;
        let tx = ours.transaction()?;
        let changed = copy::refresh_media(&tx, chat_id, &messages)?;
        tx.commit()?;
        Ok(changed)
    })
    .await
}

#[tauri::command]
pub fn sync_state(worker: State<'_, SyncWorker>) -> AppResult<SyncState> {
    worker.state()
}

#[tauri::command]
pub fn open_full_disk_access_settings(app: AppHandle) -> AppResult<()> {
    app.opener()
        .open_url(FULL_DISK_ACCESS_SETTINGS, None::<&str>)
        .map_err(|e| AppError::Message(e.to_string()))
}
