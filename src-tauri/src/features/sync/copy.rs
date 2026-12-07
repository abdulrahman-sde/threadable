use rusqlite::{OptionalExtension, Transaction, params};

use super::protobuf::byte_fields;
use super::whatsapp::WaMessage;
use crate::error::AppResult;

const SYSTEM_TYPES: &[i64] = &[6, 10];
const DELETED_TYPE: i64 = 14;

pub fn copy_new(tx: &Transaction, chat_id: i64, wa: &[WaMessage]) -> AppResult<usize> {
    let mut added = Vec::new();
    {
        let mut insert = tx.prepare(
            "INSERT OR IGNORE INTO messages
                (wa_message_id, chat_id, sent_at, sender, is_mine, is_system, text, deleted_in_wa, wa_type,
                 sender_jid, media_path, thumb_path, media_size, media_seconds, stanza_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15)",
        )?;
        let mut fill_stanza = tx.prepare(
            "UPDATE messages SET stanza_id = ?2 WHERE wa_message_id = ?1 AND stanza_id IS NULL",
        )?;
        for m in wa {
            let deleted = m.wa_type == DELETED_TYPE;
            let inserted = insert.execute(params![
                m.wa_id,
                chat_id,
                m.sent_at,
                m.sender,
                m.is_mine,
                SYSTEM_TYPES.contains(&m.wa_type),
                if deleted { None } else { m.text.as_deref() },
                deleted,
                m.wa_type,
                m.sender_jid,
                m.media.path,
                m.media.thumb,
                m.media.size,
                m.media.seconds,
                m.stanza_id,
            ])? == 1;
            if inserted {
                added.push(m);
            } else if m.stanza_id.is_some() {
                fill_stanza.execute(params![m.wa_id, m.stanza_id])?;
            }
        }
    }

    link_quotes(tx, chat_id, &added)?;

    tx.execute(
        "UPDATE chats SET last_synced_wa_id = MAX(last_synced_wa_id, ?2) WHERE id = ?1",
        params![chat_id, wa.iter().map(|m| m.wa_id).max().unwrap_or(0)],
    )?;
    Ok(added.len())
}

pub fn refresh_media(tx: &Transaction, chat_id: i64, wa: &[WaMessage]) -> AppResult<usize> {
    let mut refresh = tx.prepare(
        "UPDATE messages
            SET media_path = ?3, thumb_path = ?4, media_size = ?5, media_seconds = ?6
          WHERE chat_id = ?1 AND wa_message_id = ?2
            AND (media_path IS NOT ?3 OR thumb_path IS NOT ?4 OR media_size IS NOT ?5 OR media_seconds IS NOT ?6)",
    )?;
    let mut changed = 0;
    for m in wa {
        changed += refresh.execute(params![
            chat_id,
            m.wa_id,
            m.media.path,
            m.media.thumb,
            m.media.size,
            m.media.seconds,
        ])?;
    }
    Ok(changed)
}

pub fn avatar_owners(chat_jid: &str, wa: &[WaMessage]) -> Vec<String> {
    let mut jids: Vec<String> = std::iter::once(chat_jid.to_string())
        .chain(wa.iter().filter_map(|m| m.sender_jid.clone()))
        .collect();
    jids.sort_unstable();
    jids.dedup();
    jids
}

pub fn save_avatars(
    tx: &Transaction,
    jids: &[String],
    pictures: &[(String, String)],
) -> AppResult<()> {
    let mut forget = tx.prepare("DELETE FROM avatars WHERE jid = ?1")?;
    for jid in jids {
        forget.execute([jid])?;
    }
    let mut save = tx.prepare(
        "INSERT INTO avatars (jid, path) VALUES (?1, ?2)
         ON CONFLICT (jid) DO UPDATE SET path = excluded.path",
    )?;
    for (jid, path) in pictures {
        save.execute([jid, path])?;
    }
    Ok(())
}

fn link_quotes(tx: &Transaction, chat_id: i64, added: &[&WaMessage]) -> AppResult<()> {
    if added.iter().all(|m| m.metadata.is_none()) {
        return Ok(());
    }
    let mut find =
        tx.prepare("SELECT id FROM messages WHERE chat_id = ?1 AND stanza_id = ?2 LIMIT 1")?;
    let mut set_quote =
        tx.prepare("UPDATE messages SET quoted_id = ?3 WHERE chat_id = ?1 AND wa_message_id = ?2")?;

    for m in added {
        let Some(meta) = &m.metadata else { continue };
        let own = m.stanza_id.as_deref();
        for chunk in byte_fields(meta) {
            let Ok(stanza) = std::str::from_utf8(chunk) else {
                continue;
            };
            if Some(stanza) == own {
                continue;
            }
            let quoted: Option<i64> = find
                .query_row(params![chat_id, stanza], |r| r.get(0))
                .optional()?;
            if let Some(quoted) = quoted {
                set_quote.execute(params![chat_id, m.wa_id, quoted])?;
                break;
            }
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_connection;
    use rusqlite::Connection;

    fn msg(wa_id: i64, text: &str) -> WaMessage {
        WaMessage {
            wa_id,
            is_mine: false,
            sent_at: 1_700_000_000 + wa_id,
            wa_type: 0,
            text: Some(text.into()),
            sender: None,
            stanza_id: Some(format!("STANZA{wa_id}")),
            metadata: None,
            sender_jid: None,
            media: Default::default(),
        }
    }

    fn setup() -> (Connection, i64) {
        let conn = test_connection();
        conn.execute(
            "INSERT INTO chats (wa_chat_id, name, tracked) VALUES ('1@lid', 'Client', 1)",
            [],
        )
        .unwrap();
        let id = conn.last_insert_rowid();
        (conn, id)
    }

    fn run(conn: &mut Connection, chat: i64, wa: &[WaMessage]) -> usize {
        let tx = conn.transaction().unwrap();
        let added = copy_new(&tx, chat, wa).unwrap();
        tx.commit().unwrap();
        added
    }

    fn row(conn: &Connection, wa_id: i64) -> (Option<String>, bool, Option<i64>) {
        conn.query_row(
            "SELECT text, deleted_in_wa, quoted_id FROM messages WHERE wa_message_id = ?1",
            [wa_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .unwrap()
    }

    fn quoting(wa_id: i64, text: &str, quoted: i64) -> WaMessage {
        let mut reply = msg(wa_id, text);
        let stanza = format!("STANZA{quoted}");
        let mut meta = vec![(5 << 3) | 2, u8::try_from(stanza.len()).unwrap()];
        meta.extend_from_slice(stanza.as_bytes());
        reply.metadata = Some(meta);
        reply
    }

    #[test]
    fn copies_new_messages_once_and_moves_the_bookmark() {
        let (mut conn, chat) = setup();
        let wa = vec![msg(1, "hello"), msg(2, "world")];
        assert_eq!(run(&mut conn, chat, &wa), 2);
        assert_eq!(run(&mut conn, chat, &wa), 0);
        let last: i64 = conn
            .query_row(
                "SELECT last_synced_wa_id FROM chats WHERE id = ?1",
                [chat],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(last, 2);
    }

    #[test]
    fn past_edits_and_deletes_are_ignored() {
        let (mut conn, chat) = setup();
        run(&mut conn, chat, &[msg(1, "payslips first")]);
        let mut revoked = msg(1, "payment list first");
        revoked.wa_type = DELETED_TYPE;
        assert_eq!(run(&mut conn, chat, &[revoked]), 0);
        assert_eq!(row(&conn, 1), (Some("payslips first".into()), false, None));
    }

    #[test]
    fn a_message_deleted_before_copy_is_stored_without_text() {
        let (mut conn, chat) = setup();
        let mut revoked = msg(1, "");
        revoked.wa_type = DELETED_TYPE;
        revoked.text = None;
        run(&mut conn, chat, &[revoked]);
        assert_eq!(row(&conn, 1), (None, true, None));
    }

    #[test]
    fn media_changes_only_on_refresh() {
        let (mut conn, chat) = setup();
        let mut photo = msg(1, "caption");
        photo.wa_type = 1;
        photo.media.thumb = Some("Media/x/p.thumb".into());
        run(&mut conn, chat, std::slice::from_ref(&photo));
        photo.media.path = Some("Media/x/p.jpg".into());
        photo.media.size = Some(1234);
        run(&mut conn, chat, std::slice::from_ref(&photo));
        let path = |conn: &Connection| -> Option<String> {
            conn.query_row("SELECT media_path FROM messages", [], |r| r.get(0))
                .unwrap()
        };
        assert_eq!(path(&conn), None);

        let tx = conn.transaction().unwrap();
        assert_eq!(refresh_media(&tx, chat, &[photo.clone()]).unwrap(), 1);
        assert_eq!(refresh_media(&tx, chat, &[photo]).unwrap(), 0);
        tx.commit().unwrap();
        assert_eq!(path(&conn).as_deref(), Some("Media/x/p.jpg"));
    }

    #[test]
    fn stanza_ids_are_filled_for_messages_copied_before_they_were_stored() {
        let (mut conn, chat) = setup();
        run(&mut conn, chat, &[msg(1, "old")]);
        conn.execute("UPDATE messages SET stanza_id = NULL", [])
            .unwrap();
        run(&mut conn, chat, &[msg(1, "old")]);
        let stanza: Option<String> = conn
            .query_row("SELECT stanza_id FROM messages", [], |r| r.get(0))
            .unwrap();
        assert_eq!(stanza.as_deref(), Some("STANZA1"));
    }

    #[test]
    fn avatars_follow_whatsapp_and_drop_removed_photos() {
        let (mut conn, _) = setup();
        let owners = avatar_owners("1@lid", &[]);
        let tx = conn.transaction().unwrap();
        save_avatars(
            &tx,
            &owners,
            &[("1@lid".into(), "Media/Profile/1-1".into())],
        )
        .unwrap();
        save_avatars(
            &tx,
            &owners,
            &[("1@lid".into(), "Media/Profile/1-2".into())],
        )
        .unwrap();
        tx.commit().unwrap();
        let path: String = conn
            .query_row("SELECT path FROM avatars WHERE jid = '1@lid'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(path, "Media/Profile/1-2");
        let tx = conn.transaction().unwrap();
        save_avatars(&tx, &owners, &[]).unwrap();
        tx.commit().unwrap();
        let left: i64 = conn
            .query_row("SELECT COUNT(*) FROM avatars", [], |r| r.get(0))
            .unwrap();
        assert_eq!(left, 0);
    }

    #[test]
    fn system_messages_are_stored_not_searched() {
        let (mut conn, chat) = setup();
        let mut system = msg(1, "Anna added Ben");
        system.wa_type = 6;
        run(&mut conn, chat, &[system]);
        let hits: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM messages_fts WHERE messages_fts MATCH 'anna'",
                [],
                |r| r.get(0),
            )
            .unwrap();
        assert_eq!(hits, 0);
        assert_eq!(row(&conn, 1).0.as_deref(), Some("Anna added Ben"));
    }

    #[test]
    fn replies_link_to_quotes_in_the_same_sync_and_in_earlier_ones() {
        let (mut conn, chat) = setup();
        run(
            &mut conn,
            chat,
            &[
                msg(1, "Zahlungsliste is the main way"),
                quoting(2, "got it", 1),
            ],
        );
        run(&mut conn, chat, &[quoting(3, "still true?", 1)]);
        let quoted_id: i64 = conn
            .query_row("SELECT id FROM messages WHERE wa_message_id = 1", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(row(&conn, 2).2, Some(quoted_id));
        assert_eq!(row(&conn, 3).2, Some(quoted_id));
    }
}
