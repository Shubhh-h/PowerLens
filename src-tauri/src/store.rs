use powerlens::sensor::{now, Rows};
use rusqlite::{params, Connection};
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
pub fn save(db: &Connection, r: &Rows) -> rusqlite::Result<()> {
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
    db.execute(
        "INSERT OR REPLACE INTO log VALUES(?,?)",
        params![t, data.to_string()],
    )?;
    db.execute("DELETE FROM log WHERE t < ? - (SELECT days FROM settings)*86400 OR t <= (SELECT t FROM log ORDER BY t DESC LIMIT 1 OFFSET 60000)",[now()])?;
    Ok(())
}
#[tauri::command]
pub fn history(
    db: tauri::State<Store>,
    days: Option<u32>,
    before: Option<u64>,
) -> Result<Value, String> {
    let db = db.0.lock().map_err(|_| "History unavailable")?;
    if let Some(d) = days {
        if !matches!(d, 1 | 3 | 7 | 30) {
            return Err("Invalid retention".into());
        }
        db.execute("UPDATE settings SET days=?", [d])
            .map_err(|e| e.to_string())?;
    }
    list(&db, before.unwrap_or(now() + 1)).map_err(|e| e.to_string())
}
fn list(db: &Connection, before: u64) -> rusqlite::Result<Value> {
    let mut q = db.prepare("SELECT data FROM log WHERE t<? ORDER BY t DESC LIMIT 600")?;
    let entries = q
        .query_map([before], |r| r.get::<_, String>(0))?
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
    save(&db, &vec![]).unwrap();
    assert_eq!(
        list(&db, now() + 1).unwrap()["entries"]
            .as_array()
            .unwrap()
            .len(),
        1
    )
}
