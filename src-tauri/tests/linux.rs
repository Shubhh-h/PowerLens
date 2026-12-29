#![cfg(target_os = "linux")]
use powerlens::{battery::*, Monitor};
#[test]
fn machine() {
    let mut m = Monitor::default();
    m.sample();
    std::thread::sleep(std::time::Duration::from_millis(100));
    assert!(m.sample().iter().any(|x| x.id == "CPU · cpu"))
}
#[test]
fn packs() {
    let dir = std::env::temp_dir().join(format!("powerlens-{}", std::process::id()));
    std::fs::create_dir(&dir).unwrap();
    let mut p = Packs::default();
    let mut sample = |t| {
        let mut r = vec![];
        batteries(dir.to_str().unwrap(), &mut r, &mut p, t);
        r
    };
    assert!(sample(0).is_empty());
    for d in ["A", "B"] {
        let path = dir.join(d);
        std::fs::create_dir(&path).unwrap();
        for (k, v) in [
            ("type", "Battery"),
            ("status", "Discharging"),
            ("energy_now", "30000000"),
            ("voltage_now", "12000000"),
            ("current_now", "1000000"),
        ] {
            std::fs::write(path.join(k), v).unwrap()
        }
    }
    sample(1);
    sample(2);
    assert_eq!(
        sample(3)
            .iter()
            .filter(|x| x.id.ends_with("Remaining") && x.value.as_deref() == Some("2.50"))
            .count(),
        2
    );
    assert_eq!(health(30., 40.), Some(75.));
    assert_eq!(health(30., 0.), None);
    std::fs::remove_file(dir.join("A/current_now")).unwrap();
    std::fs::write(dir.join("A/energy_now"), "29800000").unwrap();
    assert!(sample(61)
        .iter()
        .any(|x| x.status == "Estimated" && x.unit == "W"));
    assert!(sample(62)
        .iter()
        .any(|x| x.id == "Battery A · Flow" && x.status == "Estimated"));
    std::fs::write(dir.join("A/status"), "Charging").unwrap();
    assert!(!sample(63)
        .iter()
        .any(|x| x.id == "Battery A · Flow" && x.value.is_some()));
    std::fs::write(dir.join("A/energy_now"), "31000000").unwrap();
    assert!(!sample(250)
        .iter()
        .any(|x| x.id == "Battery A · Flow" && x.value.is_some()));
    std::fs::remove_dir_all(&dir).unwrap();
    assert!(sample(251).is_empty())
}

#[test]
fn background_avoids_task_history_and_overview_avoids_handles() {
    use powerlens::Profile;
    let mut m = Monitor::default();
    let background = m.sample_for(Profile::Background);
    assert!(!background.iter().any(|v| v.id.starts_with("App ")));
    assert!(background.iter().any(|v| v.source.contains("UPower")));
    let overview = m.sample_for(Profile::Overview);
    assert!(!overview
        .iter()
        .any(|v| v.id.contains("· Handle") || v.id.contains("· Disk read")));
    assert!(overview.iter().any(|v| v.id == "System · Kernel"));
}
