//! One producer, one active WebView subscription. The renderer never polls.
use crate::store;
use powerlens::{
    sensor::{self, Metric, Rows},
    Monitor, Profile,
};
use std::{
    sync::mpsc::{self, Receiver, RecvTimeoutError, SyncSender},
    time::{Duration, Instant},
};
use tauri::ipc::{self, Channel};

#[derive(Clone, Copy, Debug, serde::Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum View {
    Overview,
    Issues,
    Live,
    Battery,
    Compute,
    Sleep,
    Apps,
    Doctor,
    Experiments,
    History,
    Settings,
    Hidden,
}
impl View {
    fn profile(self) -> Profile {
        match self {
            Self::Hidden => Profile::Background,
            Self::Live | Self::Apps | Self::Doctor => Profile::Detail,
            _ => Profile::Overview,
        }
    }

    fn include(self, m: &Metric) -> bool {
        let k = &m.id;
        match self {
            Self::Live | Self::Doctor => true,
            Self::Apps => k.starts_with("App "),
            Self::Battery => k.starts_with("Battery ") || k.starts_with("AC "),
            Self::Sleep => k.starts_with("Sleep "),
            Self::Compute => {
                k.starts_with("CPU ") || k.starts_with("GPU ") || k.starts_with("Thermal ")
            }
            Self::Issues => is_signal(m),
            Self::Overview => {
                k.starts_with("System ")
                    || k.starts_with("AC ")
                    || k == "CPU · cpu"
                    || (k.starts_with("GPU ")
                        && (k.ends_with("· State")
                            || k.ends_with("· Active share")
                            || k.ends_with("· Transition")
                            || k.ends_with("· Driver")
                            || (k.contains("· Output ") && m.value.as_deref() == Some("enabled"))))
                    || k.starts_with("Thermal ")
                    || (k.starts_with("Battery ")
                        && [
                            "Status",
                            "capacity",
                            "Flow",
                            "Health",
                            "Remaining",
                            "energy_now",
                            "energy_full",
                        ]
                        .iter()
                        .any(|s| k.ends_with(s)))
                    || (k.starts_with("App ") && k.ends_with("· CPU"))
            }
            Self::Experiments => {
                k == "CPU · cpu"
                    || k == "Display · Brightness"
                    || (k.starts_with("Battery ") && k.ends_with("· Status"))
            }
            Self::History | Self::Settings | Self::Hidden => false,
        }
    }
}

// Preserve the evidence needed for the issue count on every page without
// serializing the full sensor inventory or process list on normal updates.
// The UI owns thresholds and severity. Unsupported attributes are not faults.
fn is_signal(m: &Metric) -> bool {
    let id = m.id.as_str();
    matches!(m.status.as_str(), "Permission denied" | "Sensor fault")
        || (m.status == "Unavailable" && m.error.is_some())
        || matches!(id, "System · Storage error" | "System · Battery access")
        || id.ends_with("· Health")
        || m.unit == "°C"
        || (id.starts_with("GPU ")
            && (id.ends_with("· State")
                || id.ends_with("· Active share")
                || (id.contains("· Output ") && m.value.as_deref() == Some("enabled"))))
        || (id.starts_with("App ") && id.ends_with("· CPU"))
}

#[derive(serde::Serialize)]
pub struct Snapshot<'a> {
    time: u64,
    rows: Vec<&'a Metric>,
    signals: Vec<&'a Metric>,
    platform: &'static str,
    missing: usize,
    detailed: bool,
}
pub struct Watch {
    view: View,
    period: Duration,
    sink: Channel,
}
impl Watch {
    fn publish(&self, rows: &Rows, profile: Profile) {
        if self.view == View::Hidden || rows.is_empty() {
            return;
        }
        let mut message = Snapshot {
            time: 0,
            missing: 0,
            detailed: profile == Profile::Detail,
            platform: std::env::consts::OS,
            rows: Vec::new(),
            signals: Vec::new(),
        };
        for m in rows {
            message.time = message.time.max(m.time);
            message.missing += usize::from(m.value.is_none());
            if self.view.include(m) {
                message.rows.push(m);
            } else if is_signal(m) {
                message.signals.push(m);
            }
        }
        // A navigation can invalidate a channel before the next subscription.
        if let Ok(body) = ipc::IpcResponse::body(message) {
            let _ = self.sink.send(body);
        }
    }
}

fn interval(view: View, seconds: u64) -> Result<Duration, String> {
    if !matches!(seconds, 5 | 10 | 30 | 60) {
        return Err("Invalid sample period".into());
    }
    Ok(Duration::from_secs(if view == View::Hidden {
        60
    } else {
        seconds
    }))
}

#[tauri::command]
pub fn watch(
    view: View,
    seconds: u64,
    sink: Channel,
    sender: tauri::State<'_, SyncSender<Watch>>,
) -> Result<(), String> {
    let period = interval(view, seconds)?;
    sender
        .try_send(Watch { view, period, sink })
        .map_err(|_| "Sampler busy or stopped".to_owned())
}

pub fn start(db: rusqlite::Connection) -> std::io::Result<SyncSender<Watch>> {
    let (tx, rx) = mpsc::sync_channel(8);
    std::thread::Builder::new()
        .name("powerlens-sampler".into())
        .spawn(move || worker(db, rx))?;
    Ok(tx)
}

// Keep the requested cadence. A switch into a more detailed mode gets a
// fresh result within five seconds, without taking samples for every click.
fn delay(previous: Profile, next: Profile, period: Duration) -> Duration {
    if (previous == Profile::Background && next != previous)
        || (next == Profile::Detail && previous != next)
    {
        Duration::from_secs(5)
    } else {
        period
    }
}
fn worker(db: rusqlite::Connection, rx: Receiver<Watch>) {
    let mut writer = store::Writer::new(db);
    let mut monitor = Monitor::default();
    let mut watch: Option<Watch> = None;
    let mut last_profile = Profile::Overview;
    let mut rows = vec![];
    let mut last = Instant::now();
    loop {
        let view = watch.as_ref().map_or(View::Overview, |w| w.view);
        let period = watch.as_ref().map_or(Duration::from_secs(10), |w| w.period);
        let remaining = delay(last_profile, view.profile(), period).saturating_sub(last.elapsed());
        if !rows.is_empty() && !remaining.is_zero() {
            match rx.recv_timeout(remaining) {
                Ok(next) => {
                    // A background snapshot omits sensors and inventory. Do
                    // not replace a populated view with partial results on resume.
                    if last_profile != Profile::Background {
                        next.publish(&rows, last_profile);
                    }
                    watch = Some(next);
                    continue;
                }
                Err(RecvTimeoutError::Disconnected) => break,
                Err(RecvTimeoutError::Timeout) => {}
            }
        }
        last = Instant::now();
        last_profile = view.profile();
        rows = monitor.sample_for(last_profile);
        if let Err(e) = writer.save(&rows) {
            sensor::add(
                &mut rows,
                "System · Storage error",
                Some(e.to_string()),
                "",
                "SQLite",
                "Unavailable",
            );
        }
        if let Some(w) = &watch {
            w.publish(&rows, last_profile)
        }
    }
}

#[test]
fn cadence_and_visibility() {
    assert!(interval(View::Live, 0).is_err());
    assert_eq!(interval(View::Hidden, 5).unwrap().as_secs(), 60);
    assert_eq!(View::Doctor.profile(), Profile::Detail);
    assert_eq!(View::Overview.profile(), Profile::Overview);
    assert_eq!(View::Hidden.profile(), Profile::Background);
    let minute = Duration::from_secs(60);
    assert_eq!(
        delay(Profile::Background, Profile::Overview, minute).as_secs(),
        5
    );
    assert_eq!(
        delay(Profile::Overview, Profile::Detail, minute).as_secs(),
        5
    );
    assert_eq!(delay(Profile::Detail, Profile::Detail, minute), minute);
}

#[test]
fn issues_keep_faults_separate_from_missing_capabilities() {
    let mut r = Rows::new();
    for status in ["Unsupported", "Permission denied", "Sensor fault"] {
        sensor::add(&mut r, "Test reading", None, "", "fixture", status);
    }
    sensor::add(
        &mut r,
        "System · Storage error",
        Some("full".into()),
        "",
        "SQLite",
        "Unavailable",
    );
    assert!(!is_signal(&r[0]));
    assert!(r[1..].iter().all(|m| View::Issues.include(m)));
    assert_eq!(View::Issues.profile(), Profile::Overview);
}
