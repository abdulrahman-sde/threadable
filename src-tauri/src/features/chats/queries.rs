use rusqlite::{Connection, OptionalExtension, Row, params};
use serde::{Deserialize, Serialize};

use crate::error::{AppError, AppResult};

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LastMessage {
    pub text: Option<String>,
    pub sent_at: i64,
    pub is_mine: bool,
    pub sender: Option<String>,
    pub wa_type: i64,
    pub deleted_in_wa: bool,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ChatSummary {
    pub id: i64,
    pub name: String,
    pub kind: String,
    pub is_group: bool,
    pub pinned: bool,
    pub unread: i64,
    pub message_count: i64,
    pub synced: bool,
    pub avatar: Option<String>,
    pub last: Option<LastMessage>,
}

pub fn list_chats(conn: &Connection) -> AppResult<Vec<ChatSummary>> {
    let mut stmt = conn.prepare(
        "SELECT c.id, c.name, c.kind, c.wa_chat_id LIKE '%@g.us', c.pinned,
                MIN(c.unread, (SELECT COUNT(*) FROM messages
                                WHERE chat_id = c.id AND id > c.seen_message_id
                                  AND is_mine = 0 AND is_system = 0)),
                (SELECT COUNT(*) FROM messages WHERE chat_id = c.id),
                c.synced_at IS NOT NULL OR EXISTS (SELECT 1 FROM messages WHERE chat_id = c.id),
                l.text, l.sent_at, l.is_mine, l.sender, l.wa_type, l.deleted_in_wa, a.path
           FROM chats c
           LEFT JOIN avatars a ON a.jid = c.wa_chat_id
           LEFT JOIN messages l ON l.id = (
                SELECT id FROM messages
                 WHERE chat_id = c.id AND is_system = 0
                 ORDER BY sent_at DESC, id DESC LIMIT 1)
          WHERE c.tracked = 1
          ORDER BY c.pinned DESC, COALESCE(l.sent_at, 0) DESC, c.name",
    )?;
    let rows = stmt.query_map([], |row| {
        let sent_at: Option<i64> = row.get(9)?;
        Ok(ChatSummary {
            id: row.get(0)?,
            name: row.get(1)?,
            kind: row.get(2)?,
            is_group: row.get(3)?,
            pinned: row.get(4)?,
            unread: row.get(5)?,
            message_count: row.get(6)?,
            synced: row.get(7)?,
            avatar: row.get(14)?,
            last: match sent_at {
                None => None,
                Some(sent_at) => Some(LastMessage {
                    text: row.get(8)?,
                    sent_at,
                    is_mine: row.get(10)?,
                    sender: row.get(11)?,
                    wa_type: row.get(12)?,
                    deleted_in_wa: row.get(13)?,
                }),
            },
        })
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn set_pinned(conn: &Connection, chat_id: i64, pinned: bool) -> AppResult<()> {
    let changed = conn.execute(
        "UPDATE chats SET pinned = ?2 WHERE id = ?1",
        params![chat_id, pinned],
    )?;
    if changed == 0 {
        return Err(AppError::Message("chat not found".into()));
    }
    Ok(())
}

pub fn mark_seen(conn: &Connection, chat_id: i64) -> AppResult<()> {
    let changed = conn.execute(
        "UPDATE chats
            SET seen_message_id = COALESCE((SELECT MAX(id) FROM messages WHERE chat_id = ?1), 0)
          WHERE id = ?1",
        params![chat_id],
    )?;
    if changed == 0 {
        return Err(AppError::Message("chat not found".into()));
    }
    Ok(())
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Quote {
    pub id: i64,
    pub sender: Option<String>,
    pub is_mine: bool,
    pub text: Option<String>,
    pub wa_type: i64,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub id: i64,
    pub sent_at: i64,
    pub sender: Option<String>,
    pub is_mine: bool,
    pub is_system: bool,
    pub text: Option<String>,
    pub wa_type: i64,
    pub deleted_in_wa: bool,
    pub starred: bool,
    pub done: bool,
    pub quote: Option<Quote>,
    pub avatar: Option<String>,
    pub media: Option<Media>,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Media {
    pub path: Option<String>,
    pub thumb: Option<String>,
    pub size: Option<i64>,
    pub seconds: Option<i64>,
}

#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Anchor {
    Latest,
    Before { sent_at: i64, id: i64 },
    After { sent_at: i64, id: i64 },
    Around { message_id: i64 },
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Page {
    pub chat_id: i64,
    pub messages: Vec<Message>,
    pub has_older: bool,
    pub has_newer: bool,
}

const SELECT: &str = "SELECT m.id, m.sent_at, m.sender, m.is_mine, m.is_system, m.text, m.wa_type,
        m.deleted_in_wa, m.starred, m.done,
        q.id, q.sender, q.is_mine, q.text, q.wa_type,
        a.path, m.media_path, m.thumb_path, m.media_size, m.media_seconds
   FROM messages m
   LEFT JOIN messages q ON q.id = m.quoted_id
   LEFT JOIN avatars a ON a.jid = m.sender_jid
  WHERE m.chat_id = ?1";

fn message(row: &Row<'_>) -> rusqlite::Result<Message> {
    let quote_id: Option<i64> = row.get(10)?;
    let media = Media {
        path: row.get(16)?,
        thumb: row.get(17)?,
        size: row.get(18)?,
        seconds: row.get(19)?,
    };
    let has_media = media.path.is_some() || media.thumb.is_some() || media.size.is_some();
    Ok(Message {
        id: row.get(0)?,
        sent_at: row.get(1)?,
        sender: row.get(2)?,
        is_mine: row.get(3)?,
        is_system: row.get(4)?,
        text: row.get(5)?,
        wa_type: row.get(6)?,
        deleted_in_wa: row.get(7)?,
        starred: row.get(8)?,
        done: row.get(9)?,
        quote: match quote_id {
            None => None,
            Some(id) => Some(Quote {
                id,
                sender: row.get(11)?,
                is_mine: row.get(12)?,
                text: row.get(13)?,
                wa_type: row.get(14)?,
            }),
        },
        avatar: row.get(15)?,
        media: has_media.then_some(media),
    })
}

pub fn media_path(conn: &Connection, message_id: i64) -> AppResult<Option<String>> {
    Ok(conn
        .query_row(
            "SELECT media_path FROM messages WHERE id = ?1",
            [message_id],
            |r| r.get::<_, Option<String>>(0),
        )
        .optional()?
        .flatten())
}

fn older(conn: &Connection, chat: i64, at: (i64, i64), limit: i64) -> AppResult<Vec<Message>> {
    let sql = format!(
        "{SELECT} AND (m.sent_at, m.id) < (?2, ?3) ORDER BY m.sent_at DESC, m.id DESC LIMIT ?4"
    );
    let mut stmt = conn.prepare(&sql)?;
    let mut rows: Vec<Message> = stmt
        .query_map(params![chat, at.0, at.1, limit], message)?
        .collect::<Result<_, _>>()?;
    rows.reverse();
    Ok(rows)
}

fn newer(conn: &Connection, chat: i64, at: (i64, i64), limit: i64) -> AppResult<Vec<Message>> {
    let sql =
        format!("{SELECT} AND (m.sent_at, m.id) > (?2, ?3) ORDER BY m.sent_at, m.id LIMIT ?4");
    let mut stmt = conn.prepare(&sql)?;
    Ok(stmt
        .query_map(params![chat, at.0, at.1, limit], message)?
        .collect::<Result<_, _>>()?)
}

fn exists(conn: &Connection, chat: i64, at: (i64, i64), older_side: bool) -> AppResult<bool> {
    let cmp = if older_side { "<" } else { ">" };
    let sql = format!(
        "SELECT EXISTS (SELECT 1 FROM messages WHERE chat_id = ?1 AND (sent_at, id) {cmp} (?2, ?3))"
    );
    Ok(conn.query_row(&sql, params![chat, at.0, at.1], |r| r.get(0))?)
}

fn key(m: &Message) -> (i64, i64) {
    (m.sent_at, m.id)
}

pub fn page(conn: &Connection, chat_id: i64, anchor: Anchor, limit: i64) -> AppResult<Page> {
    let limit = limit.clamp(1, 500);
    let (chat_id, messages) = match anchor {
        Anchor::Latest => (chat_id, older(conn, chat_id, (i64::MAX, i64::MAX), limit)?),
        Anchor::Before { sent_at, id } => (chat_id, older(conn, chat_id, (sent_at, id), limit)?),
        Anchor::After { sent_at, id } => (chat_id, newer(conn, chat_id, (sent_at, id), limit)?),
        Anchor::Around { message_id } => {
            let target: Option<(i64, i64, i64)> = conn
                .query_row(
                    "SELECT chat_id, sent_at, id FROM messages WHERE id = ?1",
                    [message_id],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
                )
                .optional()?;
            let (chat, sent_at, id) =
                target.ok_or_else(|| AppError::Message("message not found".into()))?;
            let half = limit / 2;
            let mut all = older(conn, chat, (sent_at, id + 1), half + 1)?;
            all.retain(|m| key(m) <= (sent_at, id));
            all.extend(newer(conn, chat, (sent_at, id), limit - half)?);
            (chat, all)
        }
    };
    let has_older = match messages.first() {
        Some(m) => exists(conn, chat_id, key(m), true)?,
        None => false,
    };
    let has_newer = match messages.last() {
        Some(m) => exists(conn, chat_id, key(m), false)?,
        None => false,
    };
    Ok(Page {
        chat_id,
        messages,
        has_older,
        has_newer,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_connection;

    fn chat(conn: &Connection, wa: &str, pinned: bool) -> i64 {
        conn.execute(
            "INSERT INTO chats (wa_chat_id, name, tracked, pinned, last_synced_wa_id) VALUES (?1, ?1, 1, ?2, 1)",
            params![wa, pinned],
        )
        .unwrap();
        conn.last_insert_rowid()
    }

    fn msgs(conn: &Connection, chat: i64, from: i64, to: i64) {
        for i in from..=to {
            conn.execute(
                "INSERT INTO messages (wa_message_id, chat_id, sent_at, text) VALUES (?1, ?2, ?3, ?4)",
                params![chat * 10_000 + i, chat, 1_000 + i, format!("m{i}")],
            )
            .unwrap();
        }
    }

    fn texts(page: &Page) -> Vec<String> {
        page.messages
            .iter()
            .filter_map(|m| m.text.clone())
            .collect()
    }

    #[test]
    fn chats_list_pinned_first_then_newest() {
        let conn = test_connection();
        let a = chat(&conn, "a@lid", false);
        let b = chat(&conn, "b@lid", false);
        let c = chat(&conn, "c@lid", true);
        msgs(&conn, a, 1, 3);
        msgs(&conn, b, 1, 5);
        msgs(&conn, c, 1, 1);
        let list = list_chats(&conn).unwrap();
        let ids: Vec<i64> = list.iter().map(|c| c.id).collect();
        assert_eq!(ids, vec![c, b, a]);
        assert_eq!(list[1].message_count, 5);
        assert_eq!(
            list[1].last.as_ref().and_then(|l| l.text.clone()),
            Some("m5".into())
        );
    }

    #[test]
    fn opening_a_chat_clears_its_unread_until_new_messages_arrive() {
        let conn = test_connection();
        let a = chat(&conn, "a@lid", false);
        msgs(&conn, a, 1, 3);
        conn.execute("UPDATE chats SET unread = 3 WHERE id = ?1", params![a])
            .unwrap();
        assert_eq!(list_chats(&conn).unwrap()[0].unread, 3);
        mark_seen(&conn, a).unwrap();
        assert_eq!(list_chats(&conn).unwrap()[0].unread, 0);
        msgs(&conn, a, 4, 5);
        conn.execute("UPDATE chats SET unread = 5 WHERE id = ?1", params![a])
            .unwrap();
        assert_eq!(list_chats(&conn).unwrap()[0].unread, 2);
    }

    #[test]
    fn pages_walk_backwards_and_forwards() {
        let conn = test_connection();
        let a = chat(&conn, "a@lid", false);
        msgs(&conn, a, 1, 10);
        let latest = page(&conn, a, Anchor::Latest, 4).unwrap();
        assert_eq!(texts(&latest), vec!["m7", "m8", "m9", "m10"]);
        assert!(latest.has_older && !latest.has_newer);

        let first = &latest.messages[0];
        let before = page(
            &conn,
            a,
            Anchor::Before {
                sent_at: first.sent_at,
                id: first.id,
            },
            4,
        )
        .unwrap();
        assert_eq!(texts(&before), vec!["m3", "m4", "m5", "m6"]);

        let last = &before.messages[3];
        let after = page(
            &conn,
            a,
            Anchor::After {
                sent_at: last.sent_at,
                id: last.id,
            },
            2,
        )
        .unwrap();
        assert_eq!(texts(&after), vec!["m7", "m8"]);
        assert!(after.has_older && after.has_newer);
    }

    #[test]
    fn around_centres_on_the_message_and_finds_its_chat() {
        let conn = test_connection();
        let a = chat(&conn, "a@lid", false);
        msgs(&conn, a, 1, 20);
        let target: i64 = conn
            .query_row("SELECT id FROM messages WHERE text = 'm10'", [], |r| {
                r.get(0)
            })
            .unwrap();
        let around = page(&conn, 0, Anchor::Around { message_id: target }, 6).unwrap();
        assert_eq!(around.chat_id, a);
        assert_eq!(
            texts(&around),
            vec!["m7", "m8", "m9", "m10", "m11", "m12", "m13"]
        );
        assert!(around.has_older && around.has_newer);
    }

    #[test]
    fn quotes_come_with_the_message() {
        let conn = test_connection();
        let a = chat(&conn, "a@lid", false);
        msgs(&conn, a, 1, 2);
        conn.execute(
            "UPDATE messages SET quoted_id = (SELECT id FROM messages WHERE text = 'm1') WHERE text = 'm2'",
            [],
        )
        .unwrap();
        let latest = page(&conn, a, Anchor::Latest, 10).unwrap();
        let quote = latest.messages[1].quote.as_ref().unwrap();
        assert_eq!(quote.text.as_deref(), Some("m1"));
    }

    #[test]
    fn pin_unknown_chat_is_an_error() {
        let conn = test_connection();
        assert!(set_pinned(&conn, 99, true).is_err());
    }
}
