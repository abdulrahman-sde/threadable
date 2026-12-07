# Chat Finder — PRD

A personal Mac app that copies my work WhatsApp chats (read-only) and lets me find any message by word or by meaning, then jump straight to it.

- **Design:** the running app (browser preview at http://localhost:1420) · **UI rules:** `docs/UI_GUIDE.md`
- **Status:** ready to build · 2026-12-07

## 1. Why

Client and team-lead requirements arrive on WhatsApp. WhatsApp search only matches exact words, so finding "what did the client say about X" means scrolling for minutes.

**Success:** a vague question puts the right message in the top 5, and one click opens the chat at that message.

**Not in v1:** sending messages, writing to WhatsApp, other users, media search (text and captions only).

## 2. Features

| # | Feature | What it does |
|---|---|---|
| F1 | Sync | Reads WhatsApp Desktop's database read-only, copies only the chats I choose, keeps them up to date |
| F2 | Chat view | WhatsApp-style list + conversation; jump to a message and highlight it |
| F3 | Keyword search | Exact words, names, numbers (SQLite FTS5) |
| F4 | Meaning search | Local embeddings, merged with keyword results |
| F5 | Ask | Claude answers from the top matches, every claim linked to a message |
| F6 | Star / Done | Star a message; mark it done by hand. No "open" state: most messages aren't tasks |

### F1 Sync
- Source: `~/Library/Group Containers/group.net.whatsapp.WhatsApp.shared/ChatStorage.sqlite` (≈30,500 messages, 413 chats, Jan 2022 → today).
- Open with `mode=ro`; never write. WAL mode, so WhatsApp can keep running.
- Tables: `ZWAMESSAGE`, `ZWACHATSESSION`, `ZWAGROUPMEMBER`, names from `ContactsV2.sqlite`. Apple time: add 978307200 for Unix time.
- **Choose chats** (the + button): tick which chats to track and tag each as Client / Team. Untracked chats are never copied.
- Incremental: per chat, copy only messages newer than the last synced ID. Runs only when I press "Sync now" (never by itself).
- Copied messages are never corrected: later edits and deletes in WhatsApp are ignored. Quoted replies keep the link. Settings can refresh one chat's media links.
- System messages and media without captions are stored but not searched.
- **Schema guard:** if the expected tables or columns are missing, stop syncing and say so; copied data stays.
- If macOS blocks the folder, show how to grant Full Disk Access.
- Never use unofficial WhatsApp APIs (Baileys, whatsapp-web.js).

### F2 Chat view
- Sidebar: chats (pinned first), All / Client / Team tabs, "Find a chat" field, sync status footer.
- Conversation: bubbles, day labels, runs from one sender, quotes, files. Only visible rows are drawn.
- Jump to message: scroll, highlight, load the messages around it.

### F3 + F4 Search
- One input with an Ask / Search toggle.
- Keyword (FTS5) and meaning (embedding of each message plus its neighbours) results are merged with reciprocal rank fusion.
- Results pane: message snippet with highlights, chat · date · Done; tabs All / Done / Starred.
- Embeddings run locally in the background after each sync, so browsing never waits.

### F5 Ask
- Sends only the top ~20 matches and the question to Claude.
- The answer is 1–3 sentences and must cite message IDs; each citation jumps to its message. No citation = no answer.
- The only feature that sends data off the Mac; it can be switched off.

### F6 Star / Done
- Hover actions on a message: **Done** first, then Star. Toast with Undo.
- Done: small check, message slightly greyed, `done_at` saved. Never hidden.

## 3. Privacy

Everything lives in one local SQLite file. Embeddings are local. Only Ask calls the Claude API, and only when I use it. The API key is in the macOS Keychain.

## 4. Stack

| Part | Choice |
|---|---|
| Shell | Tauri 2 |
| UI | React + TypeScript + Vite, shadcn/ui on Tailwind v4, `reicon-react` icons, transitions.dev motion |
| Backend | Rust Tauri commands (`rusqlite`, bundled SQLite + FTS5, `sqlite-vec`) |
| Embeddings | `fastembed` with `EmbeddingGemma-300m` (8-bit, 768 numbers; mostly English, some Roman Urdu) |
| Ask | Claude API (latest Sonnet) via `reqwest` |

The UI never touches a database or the network; it calls Rust commands through typed wrappers in `src/lib/tauri.ts`.

### Data model
- `chats`: id, wa_chat_id, name, kind (client/team/other), tracked, pinned, last_synced_wa_id
- `messages`: id, wa_message_id (unique), chat_id, sent_at, sender, is_mine, is_system, text, quoted_id, deleted_in_wa, starred, done, done_at
- `messages_fts` (FTS5 on text), `message_vectors` (`sqlite-vec` table: message_id, chat_id partition, embedding float[768] cosine)

### Folders
```
src/
  app/               shell only: panes layout, phone/tablet views, theme toggle, Settings dialog frame
  components/ui/     shadcn primitives (+ transitions.dev wrappers)
  styles/            globals.css (all tokens) · transitions.css
  lib/               utils.ts · tauri.ts
  features/
    sync/            F1  Choose chats, sync status, Full Disk Access help
    chats/           F2  chat list, conversation, jump to message
    search/          F3+F4  composer, results pane
    marks/           F6  Done / Star actions, toast
    ask/             F5  answer with message links, API key section
src-tauri/src/
  db/                our SQLite: connection, migrations
  features/
    sync/            read WhatsApp DB, incremental copy, schema guard
    chats/           list chats, load messages around one
    search/          FTS5, embeddings (model + background queue), sqlite-vec, rank fusion
    marks/           star / done
    ask/             Claude call, citations, Keychain key
```
A folder in `features/` is one user-facing feature from section 2, nothing else. Shared building blocks go in `components/ui` or `lib`; the window frame goes in `app`. Each feature owns its components, hooks, API calls and types, and a React feature talks only to its matching Rust feature. Settings is not a feature: the dialog in `app/` shows sections owned by `sync` and `ask`.

## 5. Build plan

We build one milestone at a time, in order. Tick a box when it is built **and** checked in the running app.

### M0 — Project setup (not a feature: the shell everything sits in)
- [x] Install Rust (`rustup`); `git init`
- [x] Scaffold Tauri 2 + React + TS + Vite in this folder
- [x] Tailwind v4 + shadcn init; `src/styles/globals.css` (tokens, radius roles, transitions bridge)
- [x] Copy the used transitions.dev snippets into `src/styles/transitions.css`; add `reicon-react`
- [x] Add the shadcn primitives we need: button, input, tabs, tooltip, dialog, dropdown-menu, sonner, skeleton, scroll-area
- [x] App shell: three panes, phone/tablet views, theme toggle, matching the mock

**Done when:** the empty shell matches the mock in light and dark at 390, 820 and 1440 px.

### M1 — Sync (F1)
- [x] Our database + migrations (`chats`, `messages`, `messages_fts`)
- [x] Open WhatsApp DB read-only; schema guard; Full Disk Access message
- [x] Choose chats dialog: list WhatsApp chats, tick + tag Client / Team
- [x] Incremental copy (edits, deletes, quotes, system messages)
- [x] Sync on open, every 10 min, "Sync now"; status text in the sidebar footer

**Done when:** my client chat syncs by itself and a new WhatsApp message shows up within 10 minutes (or at once with "Sync now").

### M2 — Chat view (F2)
- [ ] Chat list: pinned, tabs, find, unread badge, last message
- [ ] Conversation: virtualised list, runs, day labels, quotes, files
- [ ] Jump to message + highlight

**Done when:** I can read any tracked chat as comfortably as in WhatsApp.

### M3 — Keyword search (F3)
- [ ] FTS5 search command with snippets
- [ ] Composer (Search mode) → results pane; click jumps to the message
- [ ] Skeleton while loading

**Done when:** "Zahlungsliste" or "8336" finds the message instantly.

### M4 — Star / Done (F6)
- [ ] Hover actions (Done first, then Star) with icon swap + tooltip
- [ ] Toast with Undo; Done / Starred tabs in results; Starred button in the chat header

**Done when:** marks survive a restart and filter the results.

### M5 — Meaning search (F4)
- [ ] Spike: EmbeddingGemma on real messages, English + Roman Urdu
- [ ] Background embedding queue with progress
- [ ] `sqlite-vec` search + rank fusion with FTS

**Done when:** vague questions find the right message in the top 5.

### M5b — Profile photos and media (links, not copies)
- [ ] Profile photos for tracked chats and group senders (WhatsApp `ZWAPROFILEPICTUREITEM` → `Media/Profile/*.jpg`)
- [ ] Media linked in place (`ZWAMEDIAITEM` path, thumb, size, duration); photos/videos inline, voice/docs as rows; click opens in the Mac app; "Not downloaded" when WhatsApp has no file

**Done when:** your chat shows its photo, and a photo, voice note and PDF open from the conversation.

### M5c — Faster sync, accurate search (redesign, see `docs/redesign-notes.md`)
- [ ] Import: only on "Sync now"; only messages after each chat's bookmark; past edits/deletes ignored; quotes via stored `stanza_id`; Settings → refresh one chat's media
- [ ] Loader: clear progress for syncing and preparing search, "safe to close" hint
- [ ] Search speed: drop replaced searches, words live / meaning on pause, search has its own connection, model never blocks typing
- [ ] Accuracy: filler-word file, typo fix from our own words, any-word match, distance limit, filter before nearest, test set (reranker declined for now; neighbour grouping dropped after testing)

**Done when:** sync of an unchanged chat is instant, typing never stutters, and my test questions find the right message in the top 3.

### M6 — Ask (F5)
- [ ] Settings dialog: API key in Keychain, Ask on/off
- [ ] Claude call with the top 20, cited answer, links jump to messages

**Done when:** every answer links to real messages and "not found" is said when true.

### M7 — Ship
- [ ] App icon, signed build, launch at login
- [ ] Fallback: import a WhatsApp `.txt` export (fingerprint dedupe)

### Code standards
- Production quality from the first commit: typed end to end, errors handled (`Result` in Rust, a shared error helper in TS), no `unwrap()` outside tests.
- Write it once: shared helpers live in `lib/` (TS) and `db/` or a `shared` module (Rust) as soon as something is needed twice. No copy-pasted logic between features.
- Rust basics for this project: `docs/RUST_BASICS.md`.

## 6. Risks

| Risk | Answer |
|---|---|
| WhatsApp update changes its database | Schema guard stops sync; copied data stays; export import as fallback |
| Embeddings weak on Roman Urdu | EmbeddingGemma chosen for romanized text; spike in M5; keyword search still catches exact terms |
| AI invents things | Citations required; no citation = no answer |
| Client data leaks | Local storage and embeddings; Ask is opt-in and sends only the top matches |

## 7. Open questions

1. Where does the Ask answer appear (top of the Results pane, or inline)?
2. Border beam on the composer: Magic UI Shine Border, Border Beam, or none?
3. Which chats to track first.
4. App name.
