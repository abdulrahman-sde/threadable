use std::path::PathBuf;

use fastembed::{EmbeddingModel, TextEmbedding, TextInitOptions};
use rusqlite::{Connection, params};

use super::vectors::normalize;
use crate::error::{AppError, AppResult};

pub const DIMENSIONS: usize = 768;
const MAX_PART_CHARS: usize = 400;
const BATCH: usize = 16;
const QUERY_PROMPT: &str = "task: search result | query: ";
const PASSAGE_PROMPT: &str = "title: none | text: ";

pub struct Embedder(TextEmbedding);

impl Embedder {
    pub fn load(cache_dir: PathBuf) -> AppResult<Self> {
        let options = TextInitOptions::new(EmbeddingModel::EmbeddingGemma300MQ)
            .with_cache_dir(cache_dir)
            .with_show_download_progress(false);
        TextEmbedding::try_new(options)
            .map(Self)
            .map_err(|e| AppError::Message(format!("couldn't load the search model: {e}")))
    }

    pub fn embed(&mut self, texts: &[String]) -> AppResult<Vec<Vec<f32>>> {
        let vectors = self
            .0
            .embed(texts, Some(BATCH))
            .map_err(|e| AppError::Message(format!("couldn't embed text: {e}")))?;
        Ok(vectors.into_iter().map(normalize).collect())
    }

    pub fn embed_query(&mut self, query: &str) -> AppResult<Vec<f32>> {
        let mut out = self.embed(&[format!("{QUERY_PROMPT}{query}")])?;
        out.pop()
            .ok_or_else(|| AppError::Message("no vector for query".into()))
    }
}

fn clip(text: &str) -> &str {
    match text.char_indices().nth(MAX_PART_CHARS) {
        Some((at, _)) => &text[..at],
        None => text,
    }
}

pub struct Pending {
    pub message_id: i64,
    pub chat_id: i64,
    pub passage: String,
}

const SEARCHABLE: &str = "is_system = 0 AND text IS NOT NULL AND length(trim(text)) > 1";

pub fn count_pending(conn: &Connection) -> AppResult<usize> {
    let sql = format!(
        "SELECT COUNT(*) FROM messages m
          WHERE {SEARCHABLE} AND NOT EXISTS (SELECT 1 FROM message_vectors v WHERE v.message_id = m.id)"
    );
    let n: i64 = conn.query_row(&sql, [], |r| r.get(0))?;
    Ok(usize::try_from(n).unwrap_or(0))
}

pub fn next_pending(conn: &Connection, limit: usize) -> AppResult<Vec<Pending>> {
    let sql = format!(
        "SELECT m.id, m.chat_id, m.text,
                (SELECT p.text FROM messages p
                  WHERE p.chat_id = m.chat_id AND p.is_system = 0 AND p.text IS NOT NULL
                    AND (p.sent_at, p.id) < (m.sent_at, m.id)
                  ORDER BY p.sent_at DESC, p.id DESC LIMIT 1),
                (SELECT n.text FROM messages n
                  WHERE n.chat_id = m.chat_id AND n.is_system = 0 AND n.text IS NOT NULL
                    AND (n.sent_at, n.id) > (m.sent_at, m.id)
                  ORDER BY n.sent_at, n.id LIMIT 1)
           FROM messages m
          WHERE {SEARCHABLE}
            AND NOT EXISTS (SELECT 1 FROM message_vectors v WHERE v.message_id = m.id)
          ORDER BY m.sent_at DESC
          LIMIT ?1"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![i64::try_from(limit).unwrap_or(i64::MAX)], |r| {
        let text: String = r.get(2)?;
        let before: Option<String> = r.get(3)?;
        let after: Option<String> = r.get(4)?;
        Ok(Pending {
            message_id: r.get(0)?,
            chat_id: r.get(1)?,
            passage: passage(&text, before.as_deref(), after.as_deref()),
        })
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn passage(text: &str, before: Option<&str>, after: Option<&str>) -> String {
    let mut out = format!("{PASSAGE_PROMPT}{}", clip(text));
    for neighbour in [before, after].into_iter().flatten() {
        out.push('\n');
        out.push_str(clip(neighbour));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_connection;

    #[test]
    fn passages_carry_the_message_first_then_neighbours() {
        assert_eq!(
            passage("b", Some("a"), Some("c")),
            format!("{PASSAGE_PROMPT}b\na\nc")
        );
        assert_eq!(passage("only", None, None), format!("{PASSAGE_PROMPT}only"));
        let long = "x".repeat(MAX_PART_CHARS + 50);
        assert_eq!(
            passage(&long, None, None).len(),
            PASSAGE_PROMPT.len() + MAX_PART_CHARS
        );
    }

    #[test]
    fn pending_skips_system_short_and_embedded_messages() {
        let conn = test_connection();
        conn.execute_batch(
            "INSERT INTO chats (id, wa_chat_id, name) VALUES (1, 'a@lid', 'A');
             INSERT INTO messages (id, wa_message_id, chat_id, sent_at, text, is_system) VALUES
               (1, 1, 1, 1, 'first message', 0),
               (2, 2, 1, 2, 'second message', 0),
               (3, 3, 1, 3, 'joined', 1),
               (4, 4, 1, 4, 'k', 0),
               (5, 5, 1, 5, 'third message', 0);
",
        )
        .unwrap();
        super::super::vectors::store(&conn, 5, 1, &vec![0.5; DIMENSIONS]).unwrap();
        assert_eq!(count_pending(&conn).unwrap(), 2);
        let pending = next_pending(&conn, 10).unwrap();
        let ids: Vec<i64> = pending.iter().map(|p| p.message_id).collect();
        assert_eq!(ids, vec![2, 1]);
        assert_eq!(
            pending[0].passage,
            format!("{PASSAGE_PROMPT}second message\nfirst message\nk")
        );
    }

    #[test]
    #[ignore]
    fn real_model_puts_related_sentences_closer() {
        let dir = std::env::var("CHAT_FINDER_MODELS").unwrap();
        let mut e = Embedder::load(dir.into()).unwrap();
        let q = e.embed_query("are payslips required?").unwrap();
        let docs = e
            .embed(&[
                passage(
                    "Payslips are optional, the payment list is the main way",
                    None,
                    None,
                ),
                passage("We deploy the new build tonight", None, None),
            ])
            .unwrap();
        let score = |d: &Vec<f32>| d.iter().zip(&q).map(|(a, b)| a * b).sum::<f32>();
        println!("related={} unrelated={}", score(&docs[0]), score(&docs[1]));
        assert!(score(&docs[0]) > score(&docs[1]));
    }
}
