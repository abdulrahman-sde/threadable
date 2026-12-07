mod migrations;

use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, Once};
use std::time::Duration;

use rusqlite::Connection;

use crate::error::{AppError, AppResult};
use migrations::MIGRATIONS;

pub const FILE_NAME: &str = "chat-finder.sqlite";

pub struct Db(Mutex<Connection>);

pub struct DbPath(pub PathBuf);

impl Db {
    pub fn open(path: &Path) -> AppResult<Self> {
        let mut conn = connect(path)?;
        migrate(&mut conn)?;
        Ok(Self(Mutex::new(conn)))
    }

    pub fn conn(&self) -> AppResult<MutexGuard<'_, Connection>> {
        self.0
            .lock()
            .map_err(|_| AppError::Message("database lock was poisoned".into()))
    }
}

fn load_vector_extension() {
    static LOAD: Once = Once::new();
    LOAD.call_once(|| {
        let init: unsafe extern "C" fn(
            *mut rusqlite::ffi::sqlite3,
            *mut *mut std::ffi::c_char,
            *const rusqlite::ffi::sqlite3_api_routines,
        ) -> std::ffi::c_int = unsafe {
            std::mem::transmute::<*const (), _>(sqlite_vec::sqlite3_vec_init as *const ())
        };
        unsafe {
            rusqlite::ffi::sqlite3_auto_extension(Some(init));
        }
    });
}

pub fn connect(path: &Path) -> AppResult<Connection> {
    load_vector_extension();
    let conn = Connection::open(path)?;
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "foreign_keys", "ON")?;
    conn.busy_timeout(Duration::from_secs(5))?;
    Ok(conn)
}

fn user_version(conn: &Connection) -> AppResult<usize> {
    let version: i64 = conn.pragma_query_value(None, "user_version", |row| row.get(0))?;
    usize::try_from(version)
        .map_err(|_| AppError::Message(format!("invalid database version {version}")))
}

fn migrate(conn: &mut Connection) -> AppResult<()> {
    let current = user_version(conn)?;
    if current > MIGRATIONS.len() {
        return Err(AppError::Message(format!(
            "database version {current} is newer than this app supports ({})",
            MIGRATIONS.len()
        )));
    }
    for (version, sql) in (1_i64..).zip(MIGRATIONS).skip(current) {
        let tx = conn.transaction()?;
        tx.execute_batch(sql)?;
        tx.pragma_update(None, "user_version", version)?;
        tx.commit()?;
    }
    Ok(())
}

#[cfg(test)]
pub fn test_connection() -> Connection {
    load_vector_extension();
    let mut conn = Connection::open_in_memory().unwrap();
    conn.pragma_update(None, "foreign_keys", "ON").unwrap();
    migrate(&mut conn).unwrap();
    conn
}

#[cfg(test)]
mod tests {
    use super::*;

    fn memory_db() -> Connection {
        test_connection()
    }

    fn add_chat(conn: &Connection) -> i64 {
        conn.execute(
            "INSERT INTO chats (wa_chat_id, name) VALUES ('123@s.whatsapp.net', 'Client')",
            [],
        )
        .unwrap();
        conn.last_insert_rowid()
    }

    fn add_message(conn: &Connection, wa_id: i64, chat: i64, text: Option<&str>, system: bool) {
        conn.execute(
            "INSERT INTO messages (wa_message_id, chat_id, sent_at, text, is_system) VALUES (?1, ?2, 0, ?3, ?4)",
            rusqlite::params![wa_id, chat, text, system],
        )
        .unwrap();
    }

    fn search(conn: &Connection, query: &str) -> Vec<i64> {
        let mut stmt = conn
            .prepare("SELECT rowid FROM messages_fts WHERE messages_fts MATCH ?1 ORDER BY rowid")
            .unwrap();
        stmt.query_map([query], |row| row.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap()
    }

    #[test]
    fn migrations_set_version_and_run_once() {
        let mut conn = memory_db();
        assert_eq!(user_version(&conn).unwrap(), MIGRATIONS.len());
        migrate(&mut conn).unwrap();
    }

    #[test]
    fn search_finds_words_and_skips_system_and_empty() {
        let conn = memory_db();
        let chat = add_chat(&conn);
        add_message(
            &conn,
            1,
            chat,
            Some("Die Zahlungsliste ist der Hauptweg"),
            false,
        );
        add_message(&conn, 2, chat, Some("Zahlungsliste joined"), true);
        add_message(&conn, 3, chat, None, false);
        assert_eq!(search(&conn, "zahlungsliste"), vec![1]);
    }

    #[test]
    fn edits_and_deletes_keep_search_in_step() {
        let conn = memory_db();
        let chat = add_chat(&conn);
        add_message(&conn, 1, chat, Some("payslips are optional"), false);
        conn.execute(
            "UPDATE messages SET text = 'payment list first' WHERE id = 1",
            [],
        )
        .unwrap();
        assert!(search(&conn, "payslips").is_empty());
        assert_eq!(search(&conn, "payment"), vec![1]);
        conn.execute("DELETE FROM messages WHERE id = 1", [])
            .unwrap();
        assert!(search(&conn, "payment").is_empty());
    }

    #[test]
    fn umlauts_match_without_accents() {
        let conn = memory_db();
        let chat = add_chat(&conn);
        add_message(&conn, 1, chat, Some("Prüfung der Lohnabrechnung"), false);
        assert_eq!(search(&conn, "prufung"), vec![1]);
    }
}
