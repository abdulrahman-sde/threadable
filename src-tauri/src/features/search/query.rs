use std::collections::HashSet;
use std::sync::OnceLock;

use rusqlite::{Connection, OptionalExtension};

use crate::error::AppResult;

const FILLER_FILE: &str = include_str!("filler-words.txt");
const MIN_FUZZY_FILLER: usize = 5;
const MIN_CORRECTED: usize = 5;
const LONG_WORD: usize = 8;

#[derive(Debug, PartialEq)]
pub struct Prepared {
    pub fts: Option<String>,
    pub sentence: String,
    pub corrected: Option<String>,
}

fn fillers() -> &'static HashSet<&'static str> {
    static SET: OnceLock<HashSet<&'static str>> = OnceLock::new();
    SET.get_or_init(|| {
        FILLER_FILE
            .lines()
            .map(str::trim)
            .filter(|w| !w.is_empty())
            .collect()
    })
}

fn words(input: &str) -> Vec<String> {
    input
        .split(|c: char| c.is_whitespace() || c == '"')
        .map(|t| t.trim_matches(|c: char| !c.is_alphanumeric()))
        .filter(|t| !t.is_empty())
        .map(str::to_lowercase)
        .collect()
}

pub fn edit_distance(a: &str, b: &str, limit: usize) -> Option<usize> {
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    if a.len().abs_diff(b.len()) > limit {
        return None;
    }
    let width = b.len() + 1;
    let mut rows = vec![vec![0_usize; width]; a.len() + 1];
    for (j, cell) in rows[0].iter_mut().enumerate() {
        *cell = j;
    }
    for i in 1..=a.len() {
        rows[i][0] = i;
        let mut best = rows[i][0];
        for j in 1..=b.len() {
            let cost = usize::from(a[i - 1] != b[j - 1]);
            let mut d = (rows[i - 1][j] + 1)
                .min(rows[i][j - 1] + 1)
                .min(rows[i - 1][j - 1] + cost);
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                d = d.min(rows[i - 2][j - 2] + 1);
            }
            rows[i][j] = d;
            best = best.min(d);
        }
        if best > limit {
            return None;
        }
    }
    let d = rows[a.len()][b.len()];
    (d <= limit).then_some(d)
}

fn allowed_edits(word: &str) -> usize {
    match word.chars().count() {
        n if n < MIN_CORRECTED => 0,
        n if n < LONG_WORD => 1,
        _ => 2,
    }
}

fn is_number(word: &str) -> bool {
    word.chars().any(|c| c.is_ascii_digit())
}

fn known(conn: &Connection, word: &str) -> AppResult<bool> {
    let found: Option<i64> = conn
        .query_row(
            "SELECT 1 FROM messages_vocab WHERE term >= ?1 AND term < ?1 || char(1114111) LIMIT 1",
            [word],
            |r| r.get(0),
        )
        .optional()?;
    Ok(found.is_some())
}

fn looks_like_filler(word: &str) -> bool {
    word.chars().count() >= MIN_FUZZY_FILLER
        && fillers()
            .iter()
            .any(|f| f.chars().count() >= MIN_FUZZY_FILLER && edit_distance(word, f, 1).is_some())
}

struct Vocab(Vec<(String, i64)>);

impl Vocab {
    fn load(conn: &Connection) -> AppResult<Self> {
        let mut stmt = conn.prepare("SELECT term, doc FROM messages_vocab")?;
        let rows = stmt.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?;
        Ok(Self(rows.collect::<Result<_, _>>()?))
    }

    fn closest(&self, word: &str) -> Option<String> {
        let limit = allowed_edits(word);
        if limit == 0 {
            return None;
        }
        self.0
            .iter()
            .filter_map(|(term, docs)| edit_distance(word, term, limit).map(|d| (d, -docs, term)))
            .min()
            .map(|(_, _, term)| term.clone())
    }
}

enum Fate {
    Filler,
    Keep,
    Fix(String),
}

pub fn prepare(conn: &Connection, input: &str) -> AppResult<Prepared> {
    let mut vocab: Option<Vocab> = None;
    let mut fates = Vec::new();
    let all = words(input);
    for word in &all {
        let fate = if fillers().contains(word.as_str()) {
            Fate::Filler
        } else if is_number(word) || known(conn, word)? {
            Fate::Keep
        } else if looks_like_filler(word) {
            Fate::Filler
        } else {
            if vocab.is_none() {
                vocab = Some(Vocab::load(conn)?);
            }
            match vocab.as_ref().and_then(|v| v.closest(word)) {
                Some(fixed) => Fate::Fix(fixed),
                None => Fate::Keep,
            }
        };
        fates.push(fate);
    }

    let fixed_words: Vec<String> = all
        .iter()
        .zip(&fates)
        .map(|(w, f)| match f {
            Fate::Fix(fixed) => fixed.clone(),
            _ => w.clone(),
        })
        .collect();
    let mut terms: Vec<&String> = fixed_words
        .iter()
        .zip(&fates)
        .filter(|(w, f)| !matches!(f, Fate::Filler) && (w.chars().count() > 1 || is_number(w)))
        .map(|(w, _)| w)
        .collect();
    if terms.is_empty() {
        terms = fixed_words.iter().collect();
    }
    let any_fixed = fates.iter().any(|f| matches!(f, Fate::Fix(_)));
    Ok(Prepared {
        fts: (!terms.is_empty()).then(|| {
            terms
                .iter()
                .map(|t| format!("\"{t}\"*"))
                .collect::<Vec<_>>()
                .join(" OR ")
        }),
        corrected: any_fixed.then(|| fixed_words.join(" ")),
        sentence: input.trim().to_string(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_connection;

    fn conn_with(texts: &[&str]) -> Connection {
        let conn = test_connection();
        conn.execute(
            "INSERT INTO chats (id, wa_chat_id, name) VALUES (1, 'a@lid', 'A')",
            [],
        )
        .unwrap();
        for (i, text) in texts.iter().enumerate() {
            conn.execute(
                "INSERT INTO messages (wa_message_id, chat_id, sent_at, text) VALUES (?1, 1, ?1, ?2)",
                rusqlite::params![i64::try_from(i).unwrap(), text],
            )
            .unwrap();
        }
        conn
    }

    #[test]
    fn distance_counts_edits_and_swaps_and_stops_early() {
        assert_eq!(edit_distance("invoce", "invoice", 1), Some(1));
        assert_eq!(edit_distance("recieve", "receive", 1), Some(1));
        assert_eq!(edit_distance("configuraton", "configuration", 2), Some(1));
        assert_eq!(edit_distance("client", "invoice", 2), None);
    }

    #[test]
    fn drops_filler_and_matches_any_remaining_word() {
        let conn = conn_with(&["incoming invoices are missing", "client has an issue"]);
        let p = prepare(
            &conn,
            "where the client mentioned the issue regarding the incoming invoices",
        )
        .unwrap();
        assert_eq!(
            p.fts.as_deref(),
            Some("\"client\"* OR \"issue\"* OR \"incoming\"* OR \"invoices\"*")
        );
        assert_eq!(p.corrected, None);
    }

    #[test]
    fn fixes_typos_against_our_own_words_and_says_so() {
        let conn = conn_with(&[
            "incoming invoices are missing",
            "company configuration issue",
        ]);
        let p = prepare(&conn, "configuraton invoces").unwrap();
        assert_eq!(
            p.fts.as_deref(),
            Some("\"configuration\"* OR \"invoices\"*")
        );
        assert_eq!(p.corrected.as_deref(), Some("configuration invoices"));
        assert_eq!(p.sentence, "configuraton invoces");
    }

    #[test]
    fn misspelled_filler_is_dropped_but_real_words_and_prefixes_stay() {
        let conn = conn_with(&["the world order 8336", "Zahlungsliste attached"]);
        let p = prepare(&conn, "reguardng world zahlungs 8336").unwrap();
        assert_eq!(
            p.fts.as_deref(),
            Some("\"world\"* OR \"zahlungs\"* OR \"8336\"*")
        );
    }

    #[test]
    fn a_question_of_only_filler_still_searches() {
        let conn = conn_with(&["what is this"]);
        let p = prepare(&conn, "what is this").unwrap();
        assert_eq!(p.fts.as_deref(), Some("\"what\"* OR \"is\"* OR \"this\"*"));
        assert_eq!(prepare(&conn, "  ... ").unwrap().fts, None);
    }
}
