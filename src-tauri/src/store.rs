use powerlens::sensor::{now, Rows};
use rusqlite::{params, Connection, TransactionBehavior};
use serde_json::{json, Value};
use std::sync::Mutex;
pub struct Store(pub Mutex<Connection>);
pub fn init(db: &Connection) -> rusqlite::Result<()> {
    db.execute_batch(
        "PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS log(t INTEGER PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(days INTEGER);
INSERT INTO settings SELECT 7 WHERE NOT EXISTS(SELECT 1 FROM settings);
PRAGMA user_version=1;",
    )
}
// Only count the full table at startup or after another connection wrote to
// this database. Age expiry and oldest-row eviction use the integer primary key.
const CAP: usize = 60_000;
pub struct Writer {
    db: Connection,
    count: usize,
    version: Option<i64>,
}
impl Writer {
    pub fn new(db: Connection) -> Self {
        Self {
            db,
            count: 0,
            version: None,
        }
    }

    pub fn save(&mut self, r: &Rows) -> rusqlite::Result<()> {
        let t = now();
        let mut data = json!({"time":t});
        for m in r {
            let Some(v) = &m.value else { continue };
            let k = m.id.as_str();
            let number = v.parse::<f64>().ok();
            if k == "CPU · cpu" {
                data["cpu"] = json!(number)
            }
            if k == "Display · Brightness" {
                data["brightness"] = json!(number)
            }
            let tracked = k.starts_with("Battery ")
                || k.starts_with("GPU ")
                || k.starts_with("Sleep · Session")
                || k.starts_with("AC ·");
            if !tracked {
                continue;
            }
            if [
                "Status",
                "Flow",
                "energy_now",
                "capacity",
                "Active share",
                "State",
                "Transition",
                "online",
                "Health",
            ]
            .iter()
            .any(|s| k.ends_with(s))
                || k.starts_with("Sleep")
            {
                data[k] = json!(v);
                if k.ends_with("Flow") {
                    data[format!("{k} quality")] = json!(m.status)
                }
            }
        }
        self.insert(t, &data.to_string())
    }

    fn insert(&mut self, t: u64, data: &str) -> rusqlite::Result<()> {
        let tx = self
            .db
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        let version: i64 = tx.query_row("PRAGMA data_version", [], |row| row.get(0))?;
        let mut count = if self.version == Some(version) {
            self.count
        } else {
            tx.query_row("SELECT COUNT(*) FROM log", [], |row| row.get(0))?
        };
        let expired = tx
            .prepare_cached("DELETE FROM log WHERE t < ? - (SELECT days FROM settings)*86400")?
            .execute([t])?;
        count = count.saturating_sub(expired);
        let inserted = tx
            .prepare_cached("INSERT OR IGNORE INTO log VALUES(?,?)")?
            .execute(params![t, data])?;
        if inserted == 0 {
            tx.execute("UPDATE log SET data=? WHERE t=?", params![data, t])?;
        }
        count += inserted;
        if count > CAP {
            count -= tx
                .prepare_cached(
                    "DELETE FROM log WHERE t IN (SELECT t FROM log ORDER BY t LIMIT ?)",
                )?
                .execute([count - CAP])?;
        }
        tx.commit()?;
        self.count = count;
        self.version = Some(version);
        Ok(())
    }
}
#[tauri::command]
pub fn history(
    db: tauri::State<Store>,
    days: Option<u32>,
    before: Option<u64>,
    settings_only: bool,
) -> Result<Value, String> {
    let db = db.0.lock().map_err(|_| "History unavailable")?;
    if let Some(d) = days {
        if !matches!(d, 1 | 3 | 7 | 30) {
            return Err("Invalid retention".into());
        }
        db.execute("UPDATE settings SET days=?", [d])
            .map_err(|e| e.to_string())?;
    }
    list(&db, before.unwrap_or(now() + 1), settings_only).map_err(|e| e.to_string())
}
fn list(db: &Connection, before: u64, settings_only: bool) -> rusqlite::Result<Value> {
    let mut q = db.prepare("SELECT data FROM log WHERE t<? ORDER BY t DESC LIMIT ?")?;
    let entries = q
        .query_map([before, if settings_only { 0 } else { 120 }], |r| {
            r.get::<_, String>(0)
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let days = db.query_row("SELECT days FROM settings", [], |r| r.get::<_, u32>(0))?;
    Ok(json!({"days":days,"entries":entries}))
}
#[test]
fn migration() {
    let db = Connection::open_in_memory().unwrap();
    init(&db).unwrap();
    init(&db).unwrap();
    db.execute("INSERT INTO log VALUES(1,'{}')", []).unwrap();
    let mut writer = Writer::new(db);
    writer.save(&vec![]).unwrap();
    assert_eq!(
        list(&writer.db, now() + 1, false).unwrap()["entries"]
            .as_array()
            .unwrap()
            .len(),
        1
    )
}

#[test]
fn bounded_history_handles_replacements_and_expiry() {
    let db = Connection::open_in_memory().unwrap();
    init(&db).unwrap();
    db.execute_batch("WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<60000) INSERT INTO log SELECT i,'{}' FROM n").unwrap();
    let mut writer = Writer::new(db);
    writer.insert(60001, "{}").unwrap();
    writer.insert(60001, "{}").unwrap();
    assert_eq!(writer.count, CAP);
    assert_eq!(
        writer
            .db
            .query_row("SELECT MIN(t) FROM log", [], |r| r.get::<_, u64>(0))
            .unwrap(),
        2
    );
    writer.insert(900_000, "{}").unwrap();
    assert_eq!(writer.count, 1);
}
