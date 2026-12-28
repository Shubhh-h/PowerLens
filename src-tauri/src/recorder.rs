//! Foreground recorder. No GTK initialization, desktop session or daemon install.
use crate::store;
use powerlens::{Monitor, Profile};
use std::{
    fs::{File, OpenOptions, TryLockError},
    io,
    os::unix::fs::OpenOptionsExt,
    path::Path,
    time::{Duration, Instant},
};

fn lock_file(dir: &Path, name: &str) -> io::Result<File> {
    OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .mode(0o600)
        .custom_flags(libc::O_NOFOLLOW)
        .open(dir.join(name))
}

// The GUI owns a shared lock while running. A recorder releases its exclusive
// lock between transactions, then yields to a newly started GUI on its next tick.
pub fn desktop_guard(dir: &Path) -> io::Result<File> {
    let file = lock_file(dir, "desktop.lock")?;
    file.lock_shared()?;
    Ok(file)
}

pub fn run() -> Result<(), Box<dyn std::error::Error>> {
    let config: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json"))?;
    let dir = dirs::data_local_dir()
        .ok_or("No local data directory")?
        .join(
            config["identifier"]
                .as_str()
                .ok_or("Missing application identifier")?,
        );
    std::fs::create_dir_all(&dir)?;
    let guard = lock_file(&dir, "recorder.lock")?;
    guard
        .try_lock()
        .map_err(|e| format!("Could not acquire sole recorder lock ({e})"))?;
    let desktop = lock_file(&dir, "desktop.lock")?;
    let mut monitor = Monitor::default();
    let mut writer = None;
    loop {
        let start = Instant::now();
        match desktop.try_lock() {
            Ok(()) => {}
            Err(TryLockError::WouldBlock) => {
                eprintln!("PowerLens desktop is monitoring. Recorder exiting.");
                return Ok(());
            }
            Err(e) => return Err(e.into()),
        }
        if writer.is_none() {
            let db = rusqlite::Connection::open(dir.join("history.db"))?;
            store::init(&db)?;
            writer = Some(store::Writer::new(db));
            eprintln!("Recording local history every 10 seconds. Press Ctrl+C to stop.");
        }
        if let Some(w) = &mut writer {
            w.save(&monitor.sample_for(Profile::Background))?;
        }
        desktop.unlock()?;
        std::thread::sleep(Duration::from_secs(10).saturating_sub(start.elapsed()));
    }
}
