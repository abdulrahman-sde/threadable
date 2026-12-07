# Redesign notes

Notes from the user on the import / embedding / query design. Not built yet.

## Import (sync)
1. Don't compare in memory on load. Today `copy_chat` loads every copied message of the chat into a map and diffs it against every WhatsApp message.
2. Remove automatic fetching completely (decided). No sync on app open, no 10-min timer, no sync after saving chat choices. Sync runs only on demand ("Sync now").
3. Import only new messages. Past messages are never corrected: an edit or delete in WhatsApp after we copied a message is ignored, and we keep showing the version we have.
4. Proposed shape: append-only with a cursor per chat.
   - Read from WhatsApp only `Z_PK > chats.last_synced_wa_id` for that chat.
   - `INSERT OR IGNORE` new rows (so a re-run is safe); move the cursor in the same transaction.
   - First sync of a chat = cursor 0 = full copy once.
   - Quotes (decided): store each message's `stanza_id` in our DB so a new reply can find an old quoted message without reading old WhatsApp rows.
   - Media (decided): normal sync doesn't refresh old media. Settings gets an option to pick a conversation and refresh its media (re-reads media paths for that chat only).
   - Effect on embedding: only new messages need vectors.

## Query
6. Fix: every 200 ms typing pause runs the model once, and replaced requests still run to the end in the backend (the UI only ignores their answers). Options to pick from:
   - Backend keeps a "latest search" number; an older request stops before embedding or vector search.
   - Live typing runs word search only; meaning search runs on Enter (or a longer pause).
   - Remember the last few query vectors so the same text isn't embedded twice.

## Audit (2026-12-07, for snappiness)
Measured on the real DB (read-only): 2 tracked chats, 1,998 messages, 1,457 searchable, 972 with a vector, **485 still missing a vector**. Model folder 316 MB. At this size every SQL query takes under 2 ms, so the slow parts are design, not SQL.

Import
- A1. Every sync rereads every message of every tracked chat and diffs it in memory (fixed by notes 1–4).
- A2. During a sync the UI refreshes for **each chat** (`refreshKey` changes on `syncing-n`): it reloads the chat list, marks the open chat seen, then reloads the chat list again, and reloads the open conversation. Should refresh once, at the end, and only if something was added.
- A3. A sync that adds nothing still sends "synced", which wakes the indexer and refreshes the UI.

Embedding
- E1. The indexer holds the model lock while it embeds a batch of 16, and searches need the same lock. Searches typed during indexing wait for the batch to finish.
- E2. The 316 MB model loads at app start, at the same time as the first sync, and stays in memory. Could load on the first search or first pending message.
- E3. Finding pending messages: a `NOT EXISTS` check against the vector table for every message, plus two neighbour subqueries per row. It's fine now but grows with every message. With append-only import, a simple `embedded_upto` id per chat (or a flag column) replaces it.
- E4. Neighbour context means the previous message's vector never sees the next message that came later. Decide: accept it, or embed without neighbours.
- E5. 485 messages have no vector yet. Find out why (app closed mid-run, or an error) and show it in the progress UI (note 5).

Query
- Q1. Each typing pause runs the model, and replaced requests still run (note 6).
- Q2. Word search requires **every** word. A question like "did they send the invoice" gets 0 word hits (measured), so whole questions rely on meaning search alone. Consider OR plus a ranking boost for matching more words, or dropping filler words.
- Q3. Search shares the app's single `Db` connection with everything else (chat list, conversation paging, marks). A separate read-only connection for search (WAL allows it) stops them waiting on each other.
- Q4. Done/Starred tabs: meaning search takes the nearest 100 from all messages, then filters, so real matches go missing.
- Q5. Meaning search always returns something (cut is relative to the best hit). Add a fixed distance limit.

## Accuracy (decided: fix all audit items above)
Typical searches are whole sentences, e.g. "where the client mentioned the issue regarding the incoming invoices", "company configuration issue".
- R1. Word search: drop filler words (English + Roman Urdu list), match ANY remaining word, let bm25 rank messages with more matches higher. Fixes Q2.
  - Filler words live in **one file** (plain list, one word per line, English + Roman Urdu), so they can be added to over time. Nothing else holds filler words.
  - Misspelled filler words must still be caught: list common variants (kya/kia/kiya, regarding/reguarding) and allow 1 wrong letter for words of 5+ letters. Short words must match exactly, so real words aren't dropped by mistake.
- R1b. Typos in search words (decided: handle). Proposed: spell-fix against the words that actually appear in the user's chats (FTS5 `fts5vocab` table gives this list for free). Each search word that isn't in the chats is swapped for the closest chat word (1 letter off for 4–7 letters, 2 for 8+; prefer the more common word). Exact words win. The corrected sentence is also what the meaning model reads. Show "Showing results for *invoice*" so the user sees the fix. Also helps Roman Urdu spelling variants.
- R2. Meaning search: fixed distance limit (Q5); for Done/Starred, apply the filter before taking the nearest (Q4).
- R3. Reranker (proposed): after fusing, rescore the top ~50 with a cross-encoder that reads question + message together. Biggest accuracy gain. Our fastembed 7.8 already has `JINARerankerV2BaseMultilingual` and `BGERerankerV2M3` (both multilingual). Runs on Enter, not while typing.
- R4. (Tried, removed: hid the right answer in real data.) Group hits next to each other in the same chat (neighbour context makes them all match) into one result.
- R5. Test set: 10–20 real questions with the message each should find, scored before/after every change, so "more accurate" is measured.
- Optional: "client said" → messages not from me (`is_mine = 0`) ranked higher.

## Progress UI
5. Show a proper loader while syncing and while embedding. Today there is only small text: sync status (chat n of m) and the sidebar footer "Preparing search n of m".
   - Purpose (user): so the app isn't closed while indexing is still running. Show clearly "n of m left", and that closing now stops it (it continues next time).
