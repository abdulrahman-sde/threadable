use std::path::PathBuf;

use serde::Deserialize;

use super::embedder::{self, Embedder};
use super::keyword::{ResultFilter, SearchRequest};
use super::{hybrid, query, vectors};
use crate::db::Db;

#[derive(Deserialize)]
struct Case {
    q: String,
    expect: Vec<i64>,
}

fn env(name: &str) -> PathBuf {
    std::env::var(name)
        .unwrap_or_else(|_| panic!("set {name}"))
        .into()
}

#[test]
#[ignore]
fn score_search_on_the_test_set() {
    let cases: Vec<Case> =
        serde_json::from_str(&std::fs::read_to_string(env("CHAT_FINDER_TESTSET")).unwrap())
            .unwrap();
    let db = Db::open(&env("CHAT_FINDER_DB")).unwrap();
    let conn = db.conn().unwrap();
    let mut model = Embedder::load(env("CHAT_FINDER_MODELS")).unwrap();

    loop {
        let batch = embedder::next_pending(&conn, 16).unwrap();
        if batch.is_empty() {
            break;
        }
        let texts: Vec<String> = batch.iter().map(|p| p.passage.clone()).collect();
        for (p, v) in batch.iter().zip(model.embed(&texts).unwrap()) {
            vectors::store(&conn, p.message_id, p.chat_id, &v).unwrap();
        }
    }

    let rank = |meaning: bool, case: &Case, model: &mut Embedder| -> Option<usize> {
        let req = SearchRequest {
            query: case.q.clone(),
            filter: ResultFilter::All,
            chat_id: None,
            limit: 20,
            meaning,
        };
        let prepared = query::prepare(&conn, &case.q).unwrap();
        let vector = meaning.then(|| model.embed_query(&prepared.sentence).unwrap());
        hybrid::search(&conn, &req, &prepared, vector.as_deref())
            .unwrap()
            .iter()
            .position(|h| case.expect.contains(&h.message_id))
            .map(|i| i + 1)
    };

    let (mut top1, mut top3, mut top5, mut words_top5) = (0, 0, 0, 0);
    for case in &cases {
        let full = rank(true, case, &mut model);
        let words = rank(false, case, &mut model);
        let show = |r: Option<usize>| r.map_or("-".to_string(), |r| r.to_string());
        let fixed = query::prepare(&conn, &case.q).unwrap().corrected;
        println!(
            "{:>3} {:>3}  {}{}",
            show(full),
            show(words),
            case.q,
            fixed.map(|f| format!("   → {f}")).unwrap_or_default()
        );
        top1 += usize::from(full == Some(1));
        top3 += usize::from(full.is_some_and(|r| r <= 3));
        top5 += usize::from(full.is_some_and(|r| r <= 5));
        words_top5 += usize::from(words.is_some_and(|r| r <= 5));
    }
    let n = cases.len();
    println!("\nfull search: 1st {top1}/{n} · top 3 {top3}/{n} · top 5 {top5}/{n}");
    println!("words only:  top 5 {words_top5}/{n}");
}
