use std::collections::HashMap;

use rusqlite::{Connection, params};
use serde::{Deserialize, Serialize};

use super::whatsapp::WaChat;
use crate::error::AppResult;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ChatKind {
    Client,
    Team,
    Other,
}

impl ChatKind {
    fn as_str(self) -> &'static str {
        match self {
            Self::Client => "client",
            Self::Team => "team",
            Self::Other => "other",
        }
    }

    fn parse(value: &str) -> Self {
        match value {
            "client" => Self::Client,
            "team" => Self::Team,
            _ => Self::Other,
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatChoice {
    #[serde(flatten)]
    pub chat: WaChat,
    pub tracked: bool,
    pub kind: ChatKind,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatChoiceInput {
    pub wa_chat_id: String,
    pub name: String,
    pub tracked: bool,
    pub kind: ChatKind,
}

pub fn merge(conn: &Connection, chats: Vec<WaChat>) -> AppResult<Vec<ChatChoice>> {
    let mut stmt = conn.prepare("SELECT wa_chat_id, tracked, kind FROM chats")?;
    let saved: HashMap<String, (bool, ChatKind)> = stmt
        .query_map([], |row| {
            let kind: String = row.get(2)?;
            Ok((row.get(0)?, (row.get(1)?, ChatKind::parse(&kind))))
        })?
        .collect::<Result<_, _>>()?;
    Ok(chats
        .into_iter()
        .map(|chat| {
            let (tracked, kind) = saved
                .get(&chat.wa_chat_id)
                .copied()
                .unwrap_or((false, ChatKind::Other));
            ChatChoice {
                chat,
                tracked,
                kind,
            }
        })
        .collect())
}

pub fn save(conn: &mut Connection, choices: &[ChatChoiceInput]) -> AppResult<usize> {
    let tx = conn.transaction()?;
    {
        let mut stmt = tx.prepare(
            "INSERT INTO chats (wa_chat_id, name, kind, tracked) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT (wa_chat_id) DO UPDATE
                SET name = excluded.name, kind = excluded.kind, tracked = excluded.tracked",
        )?;
        for c in choices {
            stmt.execute(params![c.wa_chat_id, c.name, c.kind.as_str(), c.tracked])?;
        }
    }
    let tracked = tx.query_row("SELECT COUNT(*) FROM chats WHERE tracked = 1", [], |r| {
        r.get::<_, i64>(0)
    })?;
    tx.commit()?;
    Ok(usize::try_from(tracked).unwrap_or(0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_connection;

    fn wa(id: &str) -> WaChat {
        WaChat {
            wa_chat_id: id.into(),
            name: id.into(),
            is_group: false,
            last_message_at: None,
        }
    }

    fn input(id: &str, tracked: bool, kind: ChatKind) -> ChatChoiceInput {
        ChatChoiceInput {
            wa_chat_id: id.into(),
            name: id.into(),
            tracked,
            kind,
        }
    }

    #[test]
    fn saved_choices_come_back_and_can_be_changed() {
        let mut conn = test_connection();
        let count = save(
            &mut conn,
            &[
                input("a", true, ChatKind::Client),
                input("b", true, ChatKind::Team),
            ],
        )
        .unwrap();
        assert_eq!(count, 2);

        assert_eq!(
            save(&mut conn, &[input("b", false, ChatKind::Team)]).unwrap(),
            1
        );

        let merged = merge(&conn, vec![wa("a"), wa("b"), wa("c")]).unwrap();
        let state: Vec<(bool, ChatKind)> = merged.iter().map(|c| (c.tracked, c.kind)).collect();
        assert_eq!(
            state,
            vec![
                (true, ChatKind::Client),
                (false, ChatKind::Team),
                (false, ChatKind::Other)
            ]
        );
    }
}
