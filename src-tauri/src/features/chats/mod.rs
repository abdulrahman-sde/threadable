mod queries;

use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;

use crate::db::Db;
use crate::error::{AppError, AppResult};
use crate::features::blocking;
use crate::wa_files::WaFiles;
use queries::{Anchor, ChatSummary, Message, Page};

fn locate_message(files: &WaFiles, m: &mut Message) {
    m.avatar = m.avatar.as_deref().and_then(|p| files.avatar(p));
    if let Some(media) = &mut m.media {
        media.path = media.path.as_deref().and_then(|p| files.media(p));
        media.thumb = media.thumb.as_deref().and_then(|p| files.media(p));
    }
}

#[tauri::command]
pub async fn list_chats(app: AppHandle) -> AppResult<Vec<ChatSummary>> {
    blocking(move || {
        let mut chats = queries::list_chats(&*app.state::<Db>().conn()?)?;
        let files = app.state::<WaFiles>();
        for chat in &mut chats {
            chat.avatar = chat.avatar.as_deref().and_then(|p| files.avatar(p));
        }
        Ok(chats)
    })
    .await
}

#[tauri::command]
pub async fn load_messages(
    app: AppHandle,
    chat_id: i64,
    anchor: Anchor,
    limit: i64,
) -> AppResult<Page> {
    blocking(move || {
        let mut page = queries::page(&*app.state::<Db>().conn()?, chat_id, anchor, limit)?;
        let files = app.state::<WaFiles>();
        for m in &mut page.messages {
            locate_message(&files, m);
        }
        Ok(page)
    })
    .await
}

#[tauri::command]
pub async fn set_chat_pinned(app: AppHandle, chat_id: i64, pinned: bool) -> AppResult<()> {
    blocking(move || queries::set_pinned(&*app.state::<Db>().conn()?, chat_id, pinned)).await
}

#[tauri::command]
pub async fn mark_chat_seen(app: AppHandle, chat_id: i64) -> AppResult<()> {
    blocking(move || queries::mark_seen(&*app.state::<Db>().conn()?, chat_id)).await
}

#[tauri::command]
pub async fn open_media(app: AppHandle, message_id: i64) -> AppResult<()> {
    blocking(move || {
        let stored = queries::media_path(&*app.state::<Db>().conn()?, message_id)?;
        let path = stored
            .as_deref()
            .and_then(|p| app.state::<WaFiles>().media(p))
            .ok_or_else(|| {
                AppError::Message(
                    "This file isn't on your Mac. Download it in WhatsApp first.".into(),
                )
            })?;
        app.opener()
            .open_path(path, None::<&str>)
            .map_err(|e| AppError::Message(format!("couldn't open the file: {e}")))
    })
    .await
}
