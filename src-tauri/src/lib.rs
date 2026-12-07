mod clock;
mod db;
mod error;
mod features;
mod wa_files;

use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let db_path = dir.join(db::FILE_NAME);
            let whatsapp = features::sync::whatsapp_folder(&app.path().home_dir()?);
            app.manage(wa_files::WaFiles::new(whatsapp));
            app.manage(db::Db::open(&db_path)?);
            app.manage(db::DbPath(db_path.clone()));
            app.manage(features::search::start(
                app.handle(),
                db_path.clone(),
                &dir,
            )?);
            app.manage(features::sync::start(app.handle(), db_path)?);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            features::sync::whatsapp_status,
            features::sync::list_whatsapp_chats,
            features::sync::save_chat_choices,
            features::sync::sync_now,
            features::sync::sync_state,
            features::sync::refresh_chat_media,
            features::chats::list_chats,
            features::chats::load_messages,
            features::chats::set_chat_pinned,
            features::chats::mark_chat_seen,
            features::chats::open_media,
            features::search::search_messages,
            features::search::search_index_state,
            features::marks::set_message_mark,
            features::sync::open_full_disk_access_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
