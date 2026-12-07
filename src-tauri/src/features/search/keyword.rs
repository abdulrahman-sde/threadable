use rusqlite::{Connection, Row, ToSql, params_from_iter};
use serde::{Deserialize, Serialize};

use crate::error::AppResult;

pub const MARK_START: char = '\u{E000}';
pub const MARK_END: char = '\u{E001}';
const SNIPPET_TOKENS: i64 = 24;
const PLAIN_SNIPPET_CHARS: usize = 160;

#[derive(Debug, Clone, Copy, PartialEq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ResultFilter {
    All,
    Done,
    Starred,
}

impl ResultFilter {
    pub fn clause(self) -> Option<&'static str> {
        match self {
            Self::All => None,
            Self::Done => Some("m.done = 1"),
            Self::Starred => Some("m.starred = 1"),
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchRequest {
    pub query: String,
    pub filter: ResultFilter,
    pub chat_id: Option<i64>,
    pub limit: i64,
    #[serde(default)]
    pub meaning: bool,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    pub message_id: i64,
    pub chat_id: i64,
    pub chat_name: String,
    pub sent_at: i64,
    pub is_mine: bool,
    pub sender: Option<String>,
    pub snippet: String,
    pub done: bool,
    pub starred: bool,
}

pub fn search(
    conn: &Connection,
    req: &SearchRequest,
    fts: Option<&str>,
) -> AppResult<Vec<SearchHit>> {
    let limit = req.limit.clamp(1, 200);
    let mut filters = Vec::new();
    let mut args: Vec<Box<dyn ToSql>> = Vec::new();

    filters.extend(req.filter.clause());
    if let Some(chat_id) = req.chat_id {
        filters.push("m.chat_id = ?");
        args.push(Box::new(chat_id));
    }

    let sql = match fts {
        Some(fts) => {
            args.insert(0, Box::new(fts.to_string()));
            let extra: String = filters.iter().map(|f| format!(" AND {f}")).collect();
            format!(
                "SELECT m.id, m.chat_id, c.name, m.sent_at, m.is_mine, m.sender,
                        snippet(messages_fts, 0, '{MARK_START}', '{MARK_END}', '…', {SNIPPET_TOKENS}),
                        m.done, m.starred
                   FROM messages_fts
                   JOIN messages m ON m.id = messages_fts.rowid
                   JOIN chats c ON c.id = m.chat_id
                  WHERE messages_fts MATCH ?{extra}
                  ORDER BY bm25(messages_fts), m.sent_at DESC
                  LIMIT {limit}"
            )
        }
        None if req.filter != ResultFilter::All => {
            let clause = filters.join(" AND ");
            format!(
                "SELECT m.id, m.chat_id, c.name, m.sent_at, m.is_mine, m.sender,
                        COALESCE(m.text, ''), m.done, m.starred
                   FROM messages m
                   JOIN chats c ON c.id = m.chat_id
                  WHERE {clause}
                  ORDER BY m.sent_at DESC
                  LIMIT {limit}"
            )
        }
        None => return Ok(Vec::new()),
    };

    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(args.iter().map(|a| a.as_ref())), hit)?;
    Ok(rows.collect::<Result<_, _>>()?)
}

fn hit(row: &Row<'_>) -> rusqlite::Result<SearchHit> {
    Ok(SearchHit {
        message_id: row.get(0)?,
        chat_id: row.get(1)?,
        chat_name: row.get(2)?,
        sent_at: row.get(3)?,
        is_mine: row.get(4)?,
        sender: row.get(5)?,
        snippet: row.get(6)?,
        done: row.get(7)?,
        starred: row.get(8)?,
    })
}

fn plain_snippet(text: &str) -> String {
    match text.char_indices().nth(PLAIN_SNIPPET_CHARS) {
        Some((at, _)) => format!("{}…", text[..at].trim_end()),
        None => text.to_string(),
    }
}

pub fn hits_for(conn: &Connection, ids: &[i64], filter: ResultFilter) -> AppResult<Vec<SearchHit>> {
    if ids.is_empty() {
        return Ok(Vec::new());
    }
    let marks = filter
        .clause()
        .map(|c| format!(" AND {c}"))
        .unwrap_or_default();
    let slots = vec!["?"; ids.len()].join(", ");
    let sql = format!(
        "SELECT m.id, m.chat_id, c.name, m.sent_at, m.is_mine, m.sender,
                COALESCE(m.text, ''), m.done, m.starred
           FROM messages m
           JOIN chats c ON c.id = m.chat_id
          WHERE m.id IN ({slots}){marks}"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params_from_iter(ids), |row| {
        hit(row).map(|h| SearchHit {
            snippet: plain_snippet(&h.snippet),
            ..h
        })
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_connection;
    use rusqlite::params;

    fn setup() -> Connection {
        let conn = test_connection();
        conn.execute_batch(
            "INSERT INTO chats (id, wa_chat_id, name, tracked) VALUES (1, 'a@lid', 'Client', 1), (2, 'b@lid', 'Team', 1);",
        )
        .unwrap();
        let rows = [
            (1, 1, "The Zahlungsliste is the main way", false, false),
            (2, 1, "Order 8336 is shipped", true, false),
            (3, 2, "Zahlungsliste for October attached", false, true),
            (4, 2, "nothing to see", false, false),
        ];
        for (id, chat, text, done, starred) in rows {
            conn.execute(
                "INSERT INTO messages (id, wa_message_id, chat_id, sent_at, text, done, starred) VALUES (?1, ?1, ?2, ?1, ?3, ?4, ?5)",
                params![id, chat, text, done, starred],
            )
            .unwrap();
        }
        conn
    }

    fn req(query: &str, filter: ResultFilter, chat_id: Option<i64>) -> SearchRequest {
        SearchRequest {
            query: query.into(),
            filter,
            chat_id,
            limit: 50,
            meaning: true,
        }
    }

    fn search(conn: &Connection, req: &SearchRequest) -> AppResult<Vec<SearchHit>> {
        let prepared = crate::features::search::query::prepare(conn, &req.query)?;
        super::search(conn, req, prepared.fts.as_deref())
    }

    fn ids(hits: &[SearchHit]) -> Vec<i64> {
        let mut ids: Vec<i64> = hits.iter().map(|h| h.message_id).collect();
        ids.sort_unstable();
        ids
    }

    #[test]
    fn finds_words_numbers_and_prefixes_with_marked_snippets() {
        let conn = setup();
        let hits = search(&conn, &req("zahlungs", ResultFilter::All, None)).unwrap();
        assert_eq!(ids(&hits), vec![1, 3]);
        assert!(hits[0].snippet.contains(MARK_START) && hits[0].snippet.contains(MARK_END));
        assert_eq!(
            ids(&search(&conn, &req("8336", ResultFilter::All, None)).unwrap()),
            vec![2]
        );
    }

    #[test]
    fn filters_by_chat_done_and_starred() {
        let conn = setup();
        let in_team = search(&conn, &req("zahlungsliste", ResultFilter::All, Some(2))).unwrap();
        assert_eq!(ids(&in_team), vec![3]);
        let starred = search(&conn, &req("zahlungsliste", ResultFilter::Starred, None)).unwrap();
        assert_eq!(ids(&starred), vec![3]);
        let done_any = search(&conn, &req("", ResultFilter::Done, None)).unwrap();
        assert_eq!(ids(&done_any), vec![2]);
        assert!(
            search(&conn, &req("", ResultFilter::All, None))
                .unwrap()
                .is_empty()
        );
    }
}
