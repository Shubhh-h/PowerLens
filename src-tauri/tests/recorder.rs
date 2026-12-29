#![cfg(target_os = "linux")]
//! A private, disposable profile exercises the binary without a display
//! server and makes it impossible for a test to write the user's database.
use std::{fs, process::Command};
#[test]
fn recording_yields_to_desktop_and_rejects_duplicate() {
    let base = std::env::temp_dir().join(format!("powerlens-locks-{}", std::process::id()));
    fs::create_dir(&base).unwrap();
    let dir = base.join("org.powerlens.desktop");
    fs::create_dir(&dir).unwrap();
    let run = || {
        Command::new(env!("CARGO_BIN_EXE_powerlens"))
            .arg("--record")
            .env_remove("DISPLAY")
            .env_remove("WAYLAND_DISPLAY")
            .env("XDG_DATA_HOME", &base)
            .output()
            .unwrap()
    };

    let desktop = fs::File::create(dir.join("desktop.lock")).unwrap();
    desktop.lock_shared().unwrap();
    let result = run();
    assert!(result.status.success());
    assert!(String::from_utf8_lossy(&result.stderr).contains("desktop is monitoring"));
    assert!(!dir.join("history.db").exists());

    let recorder = fs::File::open(dir.join("recorder.lock")).unwrap();
    recorder.try_lock().unwrap();
    let result = run();
    assert!(!result.status.success());
    assert!(String::from_utf8_lossy(&result.stderr).contains("sole recorder lock"));
    fs::remove_dir_all(base).unwrap();
}
