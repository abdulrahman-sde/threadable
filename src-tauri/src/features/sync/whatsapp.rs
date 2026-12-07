use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use rusqlite::{Connection, OpenFlags, OptionalExtension};
use serde::Serialize;

use crate::error::AppResult;

const GROUP_FOLDER: &str = "Library/Group Containers/group.net.whatsapp.WhatsApp.shared";
const CHAT_STORAGE: &str = "ChatStorage.sqlite";
const CONTACTS: &str = "ContactsV2.sqlite";
const APPLE_EPOCH_OFFSET: i64 = 978_307_200;

const REQUIRED: &[(&str, &[&str])] = &[
    (
        "ZWACHATSESSION",
        &[
            "Z_PK",
            "ZCONTACTJID",
            "ZPARTNERNAME",
            "ZSESSIONTYPE",
            "ZREMOVED",
            "ZHIDDEN",
            "ZLASTMESSAGEDATE",
            "ZUNREADCOUNT",
        ],
    ),
    (
        "ZWAMESSAGE",
        &[
            "Z_PK",
            "ZCHATSESSION",
            "ZISFROMME",
            "ZMESSAGEDATE",
            "ZMESSAGETYPE",
            "ZTEXT",
            "ZFROMJID",
            "ZGROUPMEMBER",
            "ZMEDIAITEM",
            "ZSTANZAID",
            "ZPUSHNAME",
        ],
    ),
    (
        "ZWAGROUPMEMBER",
        &["Z_PK", "ZMEMBERJID", "ZCONTACTNAME", "ZFIRSTNAME"],
    ),
    ("ZWAMEDIAITEM", &["Z_PK", "ZMETADATA", "ZTITLE"]),
];

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(
    tag = "state",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum WhatsAppStatus {
    Ready { chats: i64, messages: i64 },
    NeedsFullDiskAccess,
    NotInstalled,
    SchemaChanged { missing: Vec<String> },
}

const PROFILE_FOLDER: &str = "Media/Profile/";
const TIMED_TYPES: &str = "2, 3";

pub fn folder(home: &Path) -> PathBuf {
    home.join(GROUP_FOLDER)
}

pub fn open(folder: &Path) -> Result<Connection, WhatsAppStatus> {
    match std::fs::read_dir(folder) {
        Err(e) if e.kind() == ErrorKind::PermissionDenied => {
            return Err(WhatsAppStatus::NeedsFullDiskAccess);
        }
        Err(_) => return Err(WhatsAppStatus::NotInstalled),
        Ok(_) => {}
    }
    let path = folder.join(CHAT_STORAGE);
    if !path.is_file() {
        return Err(WhatsAppStatus::NotInstalled);
    }
    let uri = format!("file:{}?mode=ro", path.display());
    let flags = OpenFlags::SQLITE_OPEN_READ_ONLY
        | OpenFlags::SQLITE_OPEN_URI
        | OpenFlags::SQLITE_OPEN_NO_MUTEX;
    Connection::open_with_flags(uri, flags).map_err(|_| WhatsAppStatus::NeedsFullDiskAccess)
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WaChat {
    pub wa_chat_id: String,
    pub name: String,
    pub is_group: bool,
    pub last_message_at: Option<i64>,
}

pub fn attach_contacts(conn: &Connection, folder: &Path) -> bool {
    let path = folder.join(CONTACTS);
    path.is_file()
        && conn
            .execute(
                "ATTACH DATABASE ?1 AS contacts",
                [format!("file:{}?mode=ro", path.display())],
            )
            .is_ok()
}

fn contact_name_sql(jid_column: &str, with_contacts: bool) -> String {
    if with_contacts {
        format!(
            "(SELECT NULLIF(c.ZFULLNAME, '') FROM contacts.ZWAADDRESSBOOKCONTACT c
               WHERE c.ZLID = {jid_column} OR c.ZWHATSAPPID = {jid_column} LIMIT 1)"
        )
    } else {
        "NULL".into()
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct WaMessage {
    pub wa_id: i64,
    pub is_mine: bool,
    pub sent_at: i64,
    pub wa_type: i64,
    pub text: Option<String>,
    pub sender: Option<String>,
    pub stanza_id: Option<String>,
    pub metadata: Option<Vec<u8>>,
    pub sender_jid: Option<String>,
    pub media: WaMedia,
}

#[derive(Debug, Default, Clone, PartialEq)]
pub struct WaMedia {
    pub path: Option<String>,
    pub thumb: Option<String>,
    pub size: Option<i64>,
    pub seconds: Option<i64>,
}

pub fn chat_messages(
    conn: &Connection,
    wa_chat_id: &str,
    after_wa_id: i64,
    with_contacts: bool,
) -> AppResult<Vec<WaMessage>> {
    let contact_name = contact_name_sql("gm.ZMEMBERJID", with_contacts);
    let sql = format!(
        "SELECT m.Z_PK,
                m.ZISFROMME,
                CAST(COALESCE(m.ZMESSAGEDATE, 0) AS INTEGER),
                m.ZMESSAGETYPE,
                COALESCE(NULLIF(m.ZTEXT, ''),
                         CASE WHEN m.ZMESSAGETYPE IN (1, 2) THEN NULLIF(i.ZTITLE, '') END),
                CASE WHEN s.ZSESSIONTYPE = 1 AND m.ZISFROMME = 0 THEN
                    COALESCE(NULLIF(gm.ZCONTACTNAME, ''), NULLIF(gm.ZFIRSTNAME, ''), {contact_name},
                             NULLIF(m.ZPUSHNAME, ''), gm.ZMEMBERJID, m.ZFROMJID)
                END,
                m.ZSTANZAID,
                i.ZMETADATA,
                CASE WHEN s.ZSESSIONTYPE = 1 AND m.ZISFROMME = 0 THEN
                    COALESCE(gm.ZMEMBERJID, m.ZFROMJID)
                END,
                NULLIF(i.ZMEDIALOCALPATH, ''),
                NULLIF(i.ZXMPPTHUMBPATH, ''),
                NULLIF(CAST(i.ZFILESIZE AS INTEGER), 0),
                CASE WHEN m.ZMESSAGETYPE IN ({TIMED_TYPES}) THEN NULLIF(CAST(i.ZMOVIEDURATION AS INTEGER), 0) END
           FROM ZWAMESSAGE m
           JOIN ZWACHATSESSION s ON s.Z_PK = m.ZCHATSESSION
           LEFT JOIN ZWAGROUPMEMBER gm ON gm.Z_PK = m.ZGROUPMEMBER
           LEFT JOIN ZWAMEDIAITEM i ON i.Z_PK = m.ZMEDIAITEM
          WHERE s.ZCONTACTJID = ?1 AND m.Z_PK > ?2
          ORDER BY m.Z_PK"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(rusqlite::params![wa_chat_id, after_wa_id], |row| {
        let date: i64 = row.get(2)?;
        Ok(WaMessage {
            wa_id: row.get(0)?,
            is_mine: row.get::<_, Option<bool>>(1)?.unwrap_or(false),
            sent_at: date + APPLE_EPOCH_OFFSET,
            wa_type: row.get::<_, Option<i64>>(3)?.unwrap_or(0),
            text: row.get(4)?,
            sender: row.get(5)?,
            stanza_id: row.get(6)?,
            metadata: row.get(7)?,
            sender_jid: row.get(8)?,
            media: WaMedia {
                path: row.get(9)?,
                thumb: row.get(10)?,
                size: row.get(11)?,
                seconds: row.get(12)?,
            },
        })
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn profile_pictures(conn: &Connection, jids: &[String]) -> AppResult<Vec<(String, String)>> {
    if jids.is_empty() {
        return Ok(Vec::new());
    }
    let slots = vec!["?"; jids.len()].join(", ");
    let sql = format!(
        "SELECT ZJID, ZPATH FROM ZWAPROFILEPICTUREITEM
          WHERE ZJID IN ({slots}) AND ZPATH LIKE '{PROFILE_FOLDER}%'"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(rusqlite::params_from_iter(jids), |row| {
        Ok((row.get(0)?, row.get(1)?))
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

pub fn unread_count(conn: &Connection, wa_chat_id: &str) -> AppResult<i64> {
    let count: Option<i64> = conn
        .query_row(
            "SELECT MAX(COALESCE(ZUNREADCOUNT, 0), 0) FROM ZWACHATSESSION WHERE ZCONTACTJID = ?1",
            [wa_chat_id],
            |row| row.get(0),
        )
        .optional()?;
    Ok(count.unwrap_or(0))
}

pub fn list_chats(conn: &Connection, with_contacts: bool) -> AppResult<Vec<WaChat>> {
    let contact_name = contact_name_sql("s.ZCONTACTJID", with_contacts);
    let sql = format!(
        "SELECT s.ZCONTACTJID,
                COALESCE(NULLIF(TRIM(s.ZPARTNERNAME), ''), {contact_name}),
                s.ZSESSIONTYPE = 1,
                CAST(s.ZLASTMESSAGEDATE AS INTEGER)
           FROM ZWACHATSESSION s
          WHERE s.ZREMOVED = 0 AND s.ZSESSIONTYPE IN (0, 1) AND s.ZCONTACTJID IS NOT NULL
          ORDER BY s.ZLASTMESSAGEDATE DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map([], |row| {
        let wa_chat_id: String = row.get(0)?;
        let name: Option<String> = row.get(1)?;
        let is_group: bool = row.get(2)?;
        let last: Option<i64> = row.get(3)?;
        Ok(WaChat {
            name: name.unwrap_or_else(|| fallback_name(&wa_chat_id, is_group)),
            wa_chat_id,
            is_group,
            last_message_at: last.map(|t| t + APPLE_EPOCH_OFFSET),
        })
    })?;
    Ok(rows.collect::<Result<_, _>>()?)
}

fn fallback_name(jid: &str, is_group: bool) -> String {
    if is_group {
        return "Unnamed group".into();
    }
    let user = jid.split('@').next().unwrap_or(jid);
    format!("+{user}")
}

pub fn missing_columns(conn: &Connection) -> AppResult<Vec<String>> {
    let mut missing = Vec::new();
    let mut stmt = conn.prepare("SELECT name FROM pragma_table_info(?1)")?;
    for (table, columns) in REQUIRED {
        let found: Vec<String> = stmt
            .query_map([table], |row| row.get(0))?
            .collect::<Result<_, _>>()?;
        if found.is_empty() {
            missing.push((*table).to_string());
            continue;
        }
        missing.extend(
            columns
                .iter()
                .filter(|c| !found.iter().any(|f| f == *c))
                .map(|c| format!("{table}.{c}")),
        );
    }
    Ok(missing)
}

pub fn status(home: &Path) -> AppResult<WhatsAppStatus> {
    let conn = match open(&folder(home)) {
        Ok(conn) => conn,
        Err(status) => return Ok(status),
    };
    let missing = match missing_columns(&conn) {
        Ok(missing) => missing,
        Err(_) => return Ok(WhatsAppStatus::NeedsFullDiskAccess),
    };
    if !missing.is_empty() {
        return Ok(WhatsAppStatus::SchemaChanged { missing });
    }
    let chats = conn.query_row("SELECT COUNT(*) FROM ZWACHATSESSION", [], |r| r.get(0))?;
    let messages = conn.query_row("SELECT COUNT(*) FROM ZWAMESSAGE", [], |r| r.get(0))?;
    Ok(WhatsAppStatus::Ready { chats, messages })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn full_schema() -> Connection {
        let conn = Connection::open_in_memory().unwrap();
        for (table, columns) in REQUIRED {
            let cols = columns.join(", ");
            conn.execute_batch(&format!("CREATE TABLE {table} ({cols});"))
                .unwrap();
        }
        conn
    }

    #[test]
    fn complete_schema_has_nothing_missing() {
        assert!(missing_columns(&full_schema()).unwrap().is_empty());
    }

    #[test]
    fn reports_missing_columns_and_tables() {
        let conn = full_schema();
        conn.execute_batch("ALTER TABLE ZWAMESSAGE DROP COLUMN ZTEXT; DROP TABLE ZWAMEDIAITEM;")
            .unwrap();
        assert_eq!(
            missing_columns(&conn).unwrap(),
            vec!["ZWAMESSAGE.ZTEXT".to_string(), "ZWAMEDIAITEM".to_string()]
        );
    }

    #[test]
    fn lists_people_and_groups_newest_first_with_names() {
        let conn = full_schema();
        conn.execute_batch(
            "INSERT INTO ZWACHATSESSION (Z_PK, ZCONTACTJID, ZPARTNERNAME, ZSESSIONTYPE, ZREMOVED, ZLASTMESSAGEDATE) VALUES
               (1, '111@lid', 'Client', 0, 0, 100),
               (2, '222@g.us', '', 1, 0, 300),
               (3, '333@newsletter', 'Channel', 5, 0, 400),
               (4, '444@lid', 'Gone', 0, 1, 500),
               (5, '4917@s.whatsapp.net', NULL, 0, 0, 200);",
        )
        .unwrap();
        let chats = list_chats(&conn, false).unwrap();
        let names: Vec<&str> = chats.iter().map(|c| c.name.as_str()).collect();
        assert_eq!(names, vec!["Unnamed group", "+4917", "Client"]);
        assert!(chats[0].is_group);
        assert_eq!(chats[2].last_message_at, Some(100 + APPLE_EPOCH_OFFSET));
    }

    #[test]
    fn missing_folder_means_not_installed() {
        let home = std::env::temp_dir().join("chat-finder-no-such-home");
        assert_eq!(status(&home).unwrap(), WhatsAppStatus::NotInstalled);
    }
}
