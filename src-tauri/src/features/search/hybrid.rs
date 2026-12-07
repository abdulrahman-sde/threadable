use std::collections::HashMap;

use rusqlite::Connection;

use super::keyword::{self, SearchHit, SearchRequest};
use super::query::Prepared;
use super::vectors;
use crate::error::AppResult;

const RRF_K: f32 = 60.0;

fn fuse(lists: &[&[i64]]) -> Vec<i64> {
    let mut scores: HashMap<i64, f32> = HashMap::new();
    let mut order: Vec<i64> = Vec::new();
    for list in lists {
        for (rank, id) in list.iter().enumerate() {
            let score = scores.entry(*id).or_insert_with(|| {
                order.push(*id);
                0.0
            });
            *score += 1.0 / (RRF_K + rank as f32 + 1.0);
        }
    }
    order.sort_by(|a, b| scores[b].total_cmp(&scores[a]));
    order
}

pub fn search(
    conn: &Connection,
    req: &SearchRequest,
    prepared: &Prepared,
    query_vector: Option<&[f32]>,
) -> AppResult<Vec<SearchHit>> {
    let by_words = keyword::search(conn, req, prepared.fts.as_deref())?;
    let Some(query_vector) = query_vector else {
        return Ok(by_words);
    };
    let limit = req.limit.clamp(1, 200);
    let by_meaning = vectors::nearest(conn, query_vector, req.chat_id, req.filter.clause(), limit)?;
    let word_ids: Vec<i64> = by_words.iter().map(|h| h.message_id).collect();
    let meaning_only: Vec<i64> = by_meaning
        .iter()
        .copied()
        .filter(|id| !word_ids.contains(id))
        .collect();

    let mut hits: HashMap<i64, SearchHit> = by_words
        .into_iter()
        .chain(keyword::hits_for(conn, &meaning_only, req.filter)?)
        .map(|h| (h.message_id, h))
        .collect();
    Ok(fuse(&[&word_ids, &by_meaning])
        .into_iter()
        .filter_map(|id| hits.remove(&id))
        .take(usize::try_from(limit).unwrap_or(0))
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_connection;
    use crate::features::search::embedder::DIMENSIONS;
    use crate::features::search::keyword::ResultFilter;
    use crate::features::search::query;

    fn unit(at: usize) -> Vec<f32> {
        let mut v = vec![0.0; DIMENSIONS];
        v[at] = 1.0;
        v
    }

    #[test]
    fn fusion_rewards_items_in_both_lists() {
        let fused = fuse(&[&[10, 20, 30], &[40, 20, 50]]);
        assert_eq!(fused[0], 20);
        assert_eq!(fused.len(), 5);
    }

    #[test]
    fn merges_word_and_meaning_matches_and_keeps_filters() {
        let conn = test_connection();
        conn.execute_batch(
            "INSERT INTO chats (id, wa_chat_id, name) VALUES (1, 'a@lid', 'A');
             INSERT INTO messages (id, wa_message_id, chat_id, sent_at, text, starred) VALUES
               (1, 1, 1, 1, 'invoice sent to the client', 0),
               (2, 2, 1, 1000, 'bill bhej diya hai kal', 1),
               (3, 3, 1, 2000, 'lunch at the usual place?', 0),
               (4, 4, 1, 60, 'ok same thing as before', 0);",
        )
        .unwrap();
        vectors::store(&conn, 1, 1, &unit(0)).unwrap();
        vectors::store(&conn, 2, 1, &unit(0)).unwrap();
        vectors::store(&conn, 3, 1, &unit(9)).unwrap();
        vectors::store(&conn, 4, 1, &unit(0)).unwrap();
        let req = |filter| SearchRequest {
            query: "invoice".into(),
            filter,
            chat_id: None,
            limit: 10,
            meaning: true,
        };
        let q = unit(0);
        let p = query::prepare(&conn, "invoice").unwrap();

        let all = search(&conn, &req(ResultFilter::All), &p, Some(&q)).unwrap();
        let ids: Vec<i64> = all.iter().map(|h| h.message_id).collect();
        assert_eq!(ids[0], 1);
        assert_eq!(ids.len(), 3);
        assert!(ids.contains(&2) && ids.contains(&4));
        let bill = all
            .iter()
            .find(|h| h.message_id == 2)
            .map(|h| h.snippet.as_str());
        assert_eq!(bill, Some("bill bhej diya hai kal"));

        let starred = search(&conn, &req(ResultFilter::Starred), &p, Some(&q)).unwrap();
        assert_eq!(
            starred.iter().map(|h| h.message_id).collect::<Vec<_>>(),
            vec![2]
        );

        let words_only = search(&conn, &req(ResultFilter::All), &p, None).unwrap();
        assert_eq!(words_only.len(), 1);
    }
}
