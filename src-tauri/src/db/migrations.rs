pub const MIGRATIONS: &[&str] = &[
    r#"
CREATE TABLE chats (
    id                INTEGER PRIMARY KEY,
    wa_chat_id        TEXT    NOT NULL UNIQUE,
    name              TEXT    NOT NULL,
    kind              TEXT    NOT NULL DEFAULT 'other' CHECK (kind IN ('client', 'team', 'other')),
    tracked           INTEGER NOT NULL DEFAULT 0 CHECK (tracked IN (0, 1)),
    pinned            INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
    last_synced_wa_id INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE messages (
    id            INTEGER PRIMARY KEY,
    wa_message_id INTEGER NOT NULL UNIQUE,
    chat_id       INTEGER NOT NULL REFERENCES chats (id) ON DELETE CASCADE,
    sent_at       INTEGER NOT NULL,
    sender        TEXT,
    is_mine       INTEGER NOT NULL DEFAULT 0 CHECK (is_mine IN (0, 1)),
    is_system     INTEGER NOT NULL DEFAULT 0 CHECK (is_system IN (0, 1)),
    text          TEXT,
    quoted_id     INTEGER REFERENCES messages (id) ON DELETE SET NULL,
    deleted_in_wa INTEGER NOT NULL DEFAULT 0 CHECK (deleted_in_wa IN (0, 1)),
    starred       INTEGER NOT NULL DEFAULT 0 CHECK (starred IN (0, 1)),
    done          INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1)),
    done_at       INTEGER
);

CREATE INDEX messages_chat_sent ON messages (chat_id, sent_at);

CREATE VIRTUAL TABLE messages_fts USING fts5 (
    text,
    content = 'messages',
    content_rowid = 'id',
    tokenize = 'unicode61 remove_diacritics 2'
);

CREATE TRIGGER messages_fts_insert AFTER INSERT ON messages
WHEN new.is_system = 0 AND new.text IS NOT NULL
BEGIN
    INSERT INTO messages_fts (rowid, text) VALUES (new.id, new.text);
END;

CREATE TRIGGER messages_fts_delete AFTER DELETE ON messages
WHEN old.is_system = 0 AND old.text IS NOT NULL
BEGIN
    INSERT INTO messages_fts (messages_fts, rowid, text) VALUES ('delete', old.id, old.text);
END;

CREATE TRIGGER messages_fts_update_old AFTER UPDATE OF text, is_system ON messages
WHEN old.is_system = 0 AND old.text IS NOT NULL
BEGIN
    INSERT INTO messages_fts (messages_fts, rowid, text) VALUES ('delete', old.id, old.text);
END;

CREATE TRIGGER messages_fts_update_new AFTER UPDATE OF text, is_system ON messages
WHEN new.is_system = 0 AND new.text IS NOT NULL
BEGIN
    INSERT INTO messages_fts (rowid, text) VALUES (new.id, new.text);
END;
"#,
    r#"
ALTER TABLE messages ADD COLUMN wa_type INTEGER NOT NULL DEFAULT 0;
"#,
    r#"
ALTER TABLE chats ADD COLUMN unread INTEGER NOT NULL DEFAULT 0;
"#,
    r#"
CREATE TABLE message_vectors (
    message_id INTEGER PRIMARY KEY REFERENCES messages (id) ON DELETE CASCADE,
    embedding  BLOB NOT NULL
);

CREATE TRIGGER message_vectors_stale AFTER UPDATE OF text ON messages
BEGIN
    DELETE FROM message_vectors WHERE message_id = new.id;
END;
"#,
    r#"
DROP TRIGGER message_vectors_stale;
DROP TABLE message_vectors;

CREATE VIRTUAL TABLE message_vectors USING vec0 (
    message_id INTEGER PRIMARY KEY,
    chat_id    INTEGER PARTITION KEY,
    embedding  float[768] distance_metric=cosine
);

CREATE TRIGGER message_vectors_stale AFTER UPDATE OF text ON messages
BEGIN
    DELETE FROM message_vectors WHERE message_id = new.id;
END;

CREATE TRIGGER message_vectors_gone AFTER DELETE ON messages
BEGIN
    DELETE FROM message_vectors WHERE message_id = old.id;
END;
"#,
    r#"
ALTER TABLE messages ADD COLUMN sender_jid TEXT;
ALTER TABLE messages ADD COLUMN media_path TEXT;
ALTER TABLE messages ADD COLUMN thumb_path TEXT;
ALTER TABLE messages ADD COLUMN media_size INTEGER;
ALTER TABLE messages ADD COLUMN media_seconds INTEGER;

CREATE TABLE avatars (
    jid  TEXT PRIMARY KEY,
    path TEXT NOT NULL
);
"#,
    r#"
ALTER TABLE chats ADD COLUMN seen_message_id INTEGER NOT NULL DEFAULT 0;
"#,
    r#"
ALTER TABLE messages ADD COLUMN stanza_id TEXT;
CREATE INDEX messages_chat_stanza ON messages (chat_id, stanza_id) WHERE stanza_id IS NOT NULL;
ALTER TABLE chats ADD COLUMN synced_at INTEGER;
UPDATE chats SET last_synced_wa_id = 0;
"#,
    r#"
CREATE VIRTUAL TABLE messages_vocab USING fts5vocab(messages_fts, 'row');
"#,
];
