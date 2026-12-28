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
    after: Option<u64>,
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
    list(
        &db,
        before.unwrap_or(now() + 1),
        after.unwrap_or(0),
        settings_only,
    )
    .map_err(|e| e.to_string())
}
fn list(db: &Connection, before: u64, after: u64, settings_only: bool) -> rusqlite::Result<Value> {
    let mut q = db.prepare("SELECT data FROM log WHERE t<? AND t>? ORDER BY t DESC LIMIT ?")?;
    let mut entries = q
        .query_map([before, after, if settings_only { 0 } else { 121 }], |r| {
            r.get::<_, String>(0)
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    let days = db.query_row("SELECT days FROM settings", [], |r| r.get::<_, u32>(0))?;
    let more = entries.len() > 120;
    entries.truncate(120);
    Ok(json!({"days":days,"entries":entries,"more":more}))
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
        list(&writer.db, now() + 1, 0, false).unwrap()["entries"]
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

// Send plot columns once when opening Overview. No full history JSON or
// repeated device names cross IPC for the ten-minute window.
#[derive(Default, serde::Serialize)]
pub struct Plot {
    time: Vec<u64>,
    cpu: Vec<Option<f64>>,
    gpu: std::collections::BTreeMap<String, Vec<Option<f64>>>,
}

#[tauri::command]
pub fn recent(db: tauri::State<Store>) -> Result<Plot, String> {
    let db = db.0.lock().map_err(|_| "History unavailable")?;
    plot(&db, now()).map_err(|e| e.to_string())
}

fn plot(db: &Connection, end: u64) -> rusqlite::Result<Plot> {
    let mut q=db.prepare("SELECT t, data FROM (SELECT t, data FROM log WHERE t BETWEEN ? AND ? ORDER BY t DESC LIMIT 121) ORDER BY t ASC")?;
    let mut rows = q.query([end.saturating_sub(600), end])?;
    let mut out = Plot::default();
    while let Some(row) = rows.next()? {
        let index = out.time.len();
        out.time.push(row.get(0)?);
        // A corrupt or incomplete point leaves a gap instead of inventing a zero.
        let sample = serde_json::from_str::<Value>(&row.get::<_, String>(1)?).unwrap_or_default();
        out.cpu.push(sample.get("cpu").and_then(Value::as_f64));
        if let Value::Object(fields) = sample {
            for (key, value) in fields {
                if let Some(device) = key
                    .strip_suffix(" · Active share")
                    .filter(|k| k.starts_with("GPU "))
                {
                    let v = value
                        .as_f64()
                        .or_else(|| value.as_str()?.parse::<f64>().ok())
                        .filter(|v| (0.0..=100.0).contains(v));
                    if let Some(v) = v {
                        let series = out.gpu.entry(device.to_string()).or_default();
                        series.resize(index, None);
                        series.push(Some(v));
                    }
                }
            }
        }
    }
    for values in out.gpu.values_mut() {
        values.resize(out.time.len(), None);
    }
    Ok(out)
}

#[test]
fn plot_has_bounded_aligned_columns_and_gaps() {
    let db = Connection::open_in_memory().unwrap();
    init(&db).unwrap();
    for (t, v) in [
        (1, "{}"),
        (10, r#"{"cpu":0,"GPU Intel · Active share":"100.00"}"#),
        (20, r#"{"cpu":25.2,"GPU NVIDIA · Active share":"0.00"}"#),
        (30, "incomplete"),
        (40, r#"{"GPU Intel · Active share":"120"}"#),
        (611, "{}"),
    ] {
        db.execute("INSERT INTO log VALUES(?,?)", params![t, v])
            .unwrap();
    }
    let chart = plot(&db, 610).unwrap();
    assert_eq!(chart.time, [10, 20, 30, 40]);
    assert_eq!(chart.cpu, [Some(0.0), Some(25.2), None, None]);
    assert_eq!(chart.gpu["GPU Intel"], [Some(100.), None, None, None]);
    assert_eq!(chart.gpu["GPU NVIDIA"], [None, Some(0.), None, None]);
}

#[test]
fn history_pages_and_incremental_updates() {
    let db = Connection::open_in_memory().unwrap();
    init(&db).unwrap();
    for t in 1..=125 {
        db.execute("INSERT INTO log VALUES(?,?)", params![t, t.to_string()])
            .unwrap();
    }
    let page = list(&db, 126, 0, false).unwrap();
    assert_eq!(page["entries"].as_array().unwrap().len(), 120);
    assert_eq!(page["more"], true);
    assert_eq!(
        list(&db, 126, 123, false).unwrap()["entries"],
        json!(["125", "124"])
    );
    assert_eq!(
        list(&db, 6, 0, false).unwrap()["entries"],
        json!(["5", "4", "3", "2", "1"])
    );
    assert_eq!(list(&db, 121, 0, false).unwrap()["more"], false);
    assert_eq!(list(&db, 126, 0, true).unwrap()["entries"], json!([]));
    assert_eq!(plot(&db, 125).unwrap().time.len(), 121);
}
