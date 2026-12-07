use rusqlite::{Connection, params};

use super::embedder::DIMENSIONS;
use crate::error::{AppError, AppResult};

const KEEP_WITHIN: f32 = 0.1;
const MAX_DISTANCE: f32 = 0.6;
const MEANINGFUL: &str = "length(trim(m.text)) >= 15";

fn encode(vector: &[f32]) -> Vec<u8> {
    vector.iter().flat_map(|v| v.to_le_bytes()).collect()
}

pub fn normalize(mut vector: Vec<f32>) -> Vec<f32> {
    let norm = vector.iter().map(|v| v * v).sum::<f32>().sqrt();
    if norm > 0.0 {
        vector.iter_mut().for_each(|v| *v /= norm);
    }
    vector
}

fn check_size(vector: &[f32]) -> AppResult<()> {
    if vector.len() == DIMENSIONS {
        Ok(())
    } else {
        Err(AppError::Message(format!(
            "search model gave {} numbers, expected {DIMENSIONS}",
            vector.len()
        )))
    }
}

pub fn store(conn: &Connection, message_id: i64, chat_id: i64, vector: &[f32]) -> AppResult<()> {
    check_size(vector)?;
    conn.execute(
        "DELETE FROM message_vectors WHERE message_id = ?1",
        [message_id],
    )?;
    conn.execute(
        "INSERT INTO message_vectors (message_id, chat_id, embedding) VALUES (?1, ?2, ?3)",
        params![message_id, chat_id, encode(vector)],
    )?;
    Ok(())
}

pub fn nearest(
    conn: &Connection,
    query: &[f32],
    chat_id: Option<i64>,
    marks: Option<&str>,
    limit: i64,
) -> AppResult<Vec<i64>> {
    check_size(query)?;
    let sql = match marks {
        None => format!(
            "SELECT message_id, distance FROM message_vectors
              WHERE embedding MATCH ?1 AND k = ?2{}
              ORDER BY distance",
            if chat_id.is_some() {
                " AND chat_id = ?3"
            } else {
                ""
            }
        ),
        Some(clause) => format!(
            "SELECT v.message_id, vec_distance_cosine(v.embedding, ?1) AS distance
               FROM message_vectors v
               JOIN messages m ON m.id = v.message_id
              WHERE {clause}{} AND {MEANINGFUL}
              ORDER BY distance
              LIMIT ?2",
            if chat_id.is_some() {
                " AND m.chat_id = ?3"
            } else {
                ""
            }
        ),
    };
    let mut stmt = conn.prepare(&sql)?;
    let blob = encode(query);
    let map = |r: &rusqlite::Row<'_>| Ok((r.get::<_, i64>(0)?, r.get::<_, f32>(1)?));
    let rows: Vec<(i64, f32)> = match chat_id {
        Some(chat) => stmt.query_map(params![blob, limit, chat], map)?,
        None => stmt.query_map(params![blob, limit], map)?,
    }
    .collect::<Result<_, _>>()?;
    let best = rows.first().map_or(0.0, |r| r.1);
    Ok(rows
        .into_iter()
        .take_while(|(_, distance)| *distance <= MAX_DISTANCE && *distance <= best + KEEP_WITHIN)
        .map(|(id, _)| id)
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_connection;

    fn unit(at: usize, tilt: f32) -> Vec<f32> {
        let mut v = vec![0.0; DIMENSIONS];
        v[at] = 1.0;
        v[(at + 1) % DIMENSIONS] = tilt;
        normalize(v)
    }

    fn setup() -> Connection {
        let conn = test_connection();
        conn.execute_batch(
            "INSERT INTO chats (id, wa_chat_id, name) VALUES (1, 'a@lid', 'A'), (2, 'b@lid', 'B');
             INSERT INTO messages (id, wa_message_id, chat_id, sent_at, text) VALUES
               (1, 1, 1, 1, 'message number one'), (2, 2, 1, 2, 'message number two'), (3, 3, 2, 3, 'message number three'), (4, 4, 1, 4, 'message number four');",
        )
        .unwrap();
        store(&conn, 1, 1, &unit(0, 0.0)).unwrap();
        store(&conn, 2, 1, &unit(0, 0.1)).unwrap();
        store(&conn, 3, 2, &unit(0, 0.01)).unwrap();
        store(&conn, 4, 1, &unit(5, 0.0)).unwrap();
        conn
    }

    fn count(conn: &Connection) -> i64 {
        conn.query_row("SELECT COUNT(*) FROM message_vectors", [], |r| r.get(0))
            .unwrap()
    }

    #[test]
    fn nearest_ranks_by_meaning_within_a_chat() {
        let conn = setup();
        let q = unit(0, 0.0);
        assert_eq!(nearest(&conn, &q, None, None, 10).unwrap(), vec![1, 3, 2]);
        assert_eq!(nearest(&conn, &q, Some(1), None, 10).unwrap(), vec![1, 2]);
        store(&conn, 1, 1, &unit(5, 0.0)).unwrap();
        assert_eq!(nearest(&conn, &q, Some(1), None, 10).unwrap(), vec![2]);
    }

    #[test]
    fn marked_only_search_looks_at_marked_messages_first() {
        let conn = setup();
        conn.execute("UPDATE messages SET starred = 1 WHERE id = 4", [])
            .unwrap();
        let q = unit(0, 0.0);
        assert!(nearest(&conn, &q, None, None, 1).unwrap() == vec![1]);
        assert_eq!(
            nearest(&conn, &unit(5, 0.0), None, Some("m.starred = 1"), 10).unwrap(),
            vec![4]
        );
        assert!(
            nearest(&conn, &q, None, Some("m.starred = 1"), 10)
                .unwrap()
                .is_empty()
        );
    }

    #[test]
    fn vectors_go_stale_on_edit_and_go_away_on_delete() {
        let conn = setup();
        assert_eq!(count(&conn), 4);
        conn.execute("UPDATE messages SET text = 'uno' WHERE id = 1", [])
            .unwrap();
        assert_eq!(count(&conn), 3);
        conn.execute("DELETE FROM messages WHERE id = 2", [])
            .unwrap();
        assert_eq!(count(&conn), 2);
    }

    #[test]
    fn wrong_sized_vectors_are_refused() {
        let conn = setup();
        assert!(store(&conn, 1, 1, &[1.0, 0.0]).is_err());
        assert!(nearest(&conn, &[1.0], None, None, 5).is_err());
    }
}

#[cfg(test)]
mod calibrate {
    use super::*;
    use crate::features::search::embedder::Embedder;

    #[test]
    #[ignore]
    fn print_distances_on_real_data() {
        let db = std::env::var("CHAT_FINDER_DB").unwrap();
        let models = std::env::var("CHAT_FINDER_MODELS").unwrap();
        let conn = crate::db::connect(std::path::Path::new(&db)).unwrap();
        let mut model = Embedder::load(models.into()).unwrap();
        let custom = std::env::var("CHAT_FINDER_QUERY").ok();
        let defaults = [
            "where the client mentioned the issue regarding the incoming invoices",
            "company configuration issue",
            "chocolate cake recipe",
        ];
        let queries: Vec<&str> = match &custom {
            Some(q) => vec![q.as_str()],
            None => defaults.to_vec(),
        };
        for q in queries {
            let v = model.embed_query(q).unwrap();
            let mut stmt = conn
                .prepare(
                    "SELECT v.distance, substr(m.text, 1, 70) FROM message_vectors v
                       JOIN messages m ON m.id = v.message_id
                      WHERE v.embedding MATCH ?1 AND k = 8 AND length(trim(m.text)) >= 15
                      ORDER BY v.distance",
                )
                .unwrap();
            println!("\n== {q}");
            for row in stmt
                .query_map([encode(&v)], |r| {
                    Ok((r.get::<_, f32>(0)?, r.get::<_, String>(1)?))
                })
                .unwrap()
            {
                let (d, t) = row.unwrap();
                println!("{d:.3}  {}", t.replace('\n', " "));
            }
        }
    }
}
