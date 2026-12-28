#[cfg(feature = "capture")]
mod capture;
mod store;
use powerlens::{sensor::Rows, Monitor};
use std::sync::{
    atomic::{AtomicU64, Ordering},
    Mutex,
};
use tauri::Manager;
static LATEST: Mutex<Rows> = Mutex::new(Vec::new());
static PERIOD: AtomicU64 = AtomicU64::new(10);
#[tauri::command]
fn snapshot(seconds: u64) -> Result<Rows, String> {
    if ![5, 10, 30, 60].contains(&seconds) {
        return Err("Invalid sample period".into());
    }
    PERIOD.store(seconds, Ordering::Relaxed);
    Ok(LATEST.lock().map_err(|_| "Sampler failed")?.clone())
}
fn main() {
    if std::env::args().nth(1).as_deref() == Some("--benchmark") {
        let mut monitor = Monitor::default();
        let start = std::time::Instant::now();
        for _ in 0..30 {
            std::hint::black_box(monitor.sample());
        }
        println!("30 scans in {:?}", start.elapsed());
        return;
    }
    tauri::Builder::default()
        .setup(|app| {
            #[cfg(feature = "capture")]
            capture::capture(app.handle().clone());
            let dir = app.path().app_local_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let path = dir.join("history.db");
            let db = rusqlite::Connection::open(&path)?;
            store::init(&db)?;
            app.manage(store::Store(Mutex::new(rusqlite::Connection::open(path)?)));
            std::thread::spawn(move || {
                let mut m = Monitor::default();
                loop {
                    let mut rows = m.sample();
                    if let Err(e) = store::save(&db, &rows) {
                        powerlens::sensor::add(
                            &mut rows,
                            "System · Storage error",
                            Some(e.to_string()),
                            "",
                            "SQLite",
                            "Unavailable",
                        )
                    }
                    *LATEST.lock().unwrap() = rows;
                    std::thread::sleep(std::time::Duration::from_secs(
                        PERIOD.load(Ordering::Relaxed),
                    ))
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            snapshot,
            store::history,
            export_report
        ])
        .run(tauri::generate_context!())
        .expect("Desktop startup failed")
}
#[tauri::command]
fn export_report(app: tauri::AppHandle, content: String, format: String) -> Result<String, String> {
    use std::io::Write;
    if !matches!(format.as_str(), "md" | "csv" | "json") || content.len() > 32768 {
        return Err("Invalid report".into());
    }
    let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
    let p = dir.join(format!(
        "experiment-{}.{}",
        powerlens::sensor::now(),
        format
    ));
    std::fs::File::create_new(&p)
        .and_then(|mut f| f.write_all(content.as_bytes()))
        .map_err(|e| e.to_string())?;
    Ok(p.display().to_string())
}
