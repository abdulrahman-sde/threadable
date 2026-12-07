use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::clock::unix_now;
use crate::db::Db;
use crate::error::{AppError, AppResult};
use crate::features::blocking;

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mark {
    Done,
    Star,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Marks {
    pub message_id: i64,
    pub done: bool,
    pub starred: bool,
    pub done_at: Option<i64>,
}

pub fn set_mark(
    conn: &Connection,
    message_id: i64,
    mark: Mark,
    on: bool,
    at: i64,
) -> AppResult<Marks> {
    let changed = match mark {
        Mark::Done => conn.execute(
            "UPDATE messages SET done = ?2, done_at = CASE WHEN ?2 THEN ?3 END WHERE id = ?1",
            params![message_id, on, at],
        )?,
        Mark::Star => conn.execute(
            "UPDATE messages SET starred = ?2 WHERE id = ?1",
            params![message_id, on],
        )?,
    };
    if changed == 0 {
        return Err(AppError::Message("message not found".into()));
    }
    Ok(conn.query_row(
        "SELECT id, done, starred, done_at FROM messages WHERE id = ?1",
        [message_id],
        |r| {
            Ok(Marks {
                message_id: r.get(0)?,
                done: r.get(1)?,
                starred: r.get(2)?,
                done_at: r.get(3)?,
            })
        },
    )?)
}

#[tauri::command]
pub async fn set_message_mark(
    app: AppHandle,
    message_id: i64,
    mark: Mark,
    on: bool,
) -> AppResult<Marks> {
    blocking(move || {
        set_mark(
            &*app.state::<Db>().conn()?,
            message_id,
            mark,
            on,
            unix_now(),
        )
    })
    .await
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_connection;

    fn setup() -> Connection {
        let conn = test_connection();
        conn.execute_batch(
            "INSERT INTO chats (id, wa_chat_id, name) VALUES (1, 'a@lid', 'A');
             INSERT INTO messages (id, wa_message_id, chat_id, sent_at, text) VALUES (1, 1, 1, 0, 'hi');",
        )
        .unwrap();
        conn
    }

    #[test]
    fn done_sets_and_clears_the_time() {
        let conn = setup();
        let on = set_mark(&conn, 1, Mark::Done, true, 500).unwrap();
        assert_eq!((on.done, on.done_at), (true, Some(500)));
        let off = set_mark(&conn, 1, Mark::Done, false, 600).unwrap();
        assert_eq!((off.done, off.done_at), (false, None));
    }

    #[test]
    fn star_is_independent_of_done() {
        let conn = setup();
        set_mark(&conn, 1, Mark::Done, true, 1).unwrap();
        let starred = set_mark(&conn, 1, Mark::Star, true, 2).unwrap();
        assert_eq!(
            (starred.done, starred.starred, starred.done_at),
            (true, true, Some(1))
        );
    }

    #[test]
    fn unknown_message_is_an_error() {
        assert!(set_mark(&setup(), 9, Mark::Star, true, 0).is_err());
    }

    #[test]
    fn marks_survive_a_sync_edit() {
        let mut conn = setup();
        set_mark(&conn, 1, Mark::Star, true, 0).unwrap();
        let tx = conn.transaction().unwrap();
        tx.execute("UPDATE messages SET text = 'edited' WHERE id = 1", [])
            .unwrap();
        tx.commit().unwrap();
        let starred: bool = conn
            .query_row("SELECT starred FROM messages WHERE id = 1", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert!(starred);
    }
}
