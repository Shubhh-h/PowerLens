use crate::sensor::*;
#[cfg(target_os = "linux")]
pub fn brightness(r: &mut Rows) {
    for d in files("/sys/class/backlight") {
        let base = format!("/sys/class/backlight/{d}");
        if let Some(v) = number(
            r,
            "Display · Brightness",
            &format!("{base}/brightness"),
            "steps",
            1.,
            1e9,
        ) {
            if v >= 0. {
                break;
            }
        }
    }
}
#[cfg(target_os = "linux")]
pub fn devices(r: &mut Rows) {
    brightness(r);
    for d in files("/sys/bus/usb/devices")
        .iter()
        .filter(|d| !d.contains(':'))
    {
        let base = format!("/sys/bus/usb/devices/{d}");
        let name = read(&format!("{base}/product")).unwrap_or_default();
        for key in ["runtime_status", "control", "wakeup"] {
            raw(
                r,
                &format!("USB {d} {name} · {key}"),
                &format!("{base}/power/{key}"),
            );
        }
    }
    for class in ["net", "bluetooth"] {
        for d in files(&format!("/sys/class/{class}"))
            .iter()
            .filter(|d| *d != "lo")
        {
            raw(
                r,
                &format!("Radio / network · {d}"),
                &format!("/sys/class/{class}/{d}/device/power/runtime_status"),
            );
        }
    }
    for d in files("/sys/class/hwmon") {
        let p = format!("/sys/class/hwmon/{d}");
        let Ok(name) = read(&format!("{p}/name")) else {
            continue;
        };
        if !matches!(
            name.as_str(),
            "coretemp" | "k10temp" | "zenpower" | "acpitz" | "cpu_thermal"
        ) {
            continue;
        }
        for k in files(&p)
            .iter()
            .filter(|k| k.starts_with("temp") && k.ends_with("_input"))
        {
            let stem = k.trim_end_matches("_input");
            let label = read(&format!("{p}/{stem}_label")).unwrap_or_else(|_| stem.into());
            let id = format!("Thermal · {name} {d} {label}");
            if read(&format!("{p}/{stem}_fault")).as_deref() == Ok("1") {
                add(
                    r,
                    &id,
                    None,
                    "°C",
                    &format!("{p}/{stem}_fault"),
                    "Sensor fault",
                )
            } else {
                number(r, &id, &format!("{p}/{k}"), "°C", 1000., 160.);
            }
        }
    }
    if !r.iter().any(|m| m.unit == "°C" && m.value.is_some()) {
        for d in files("/sys/class/thermal")
            .iter()
            .filter(|d| d.starts_with("thermal_zone"))
        {
            let p = format!("/sys/class/thermal/{d}");
            let name = read(&format!("{p}/type")).unwrap_or_default();
            if matches!(name.as_str(), "x86_pkg_temp" | "acpitz" | "cpu-thermal") {
                number(
                    r,
                    &format!("Thermal · {name} {d}"),
                    &format!("{p}/temp"),
                    "°C",
                    1000.,
                    160.,
                );
            }
        }
    }
}
#[cfg(target_os = "linux")]
pub fn suspended() -> Option<f64> {
    fn clock(id: i32) -> Option<f64> {
        let mut ts = libc::timespec {
            tv_sec: 0,
            tv_nsec: 0,
        };
        // SAFETY: the output points to a live writable timespec.
        if unsafe { libc::clock_gettime(id, &mut ts) } != 0 {
            return None;
        }
        Some(ts.tv_sec as f64 + ts.tv_nsec as f64 / 1e9)
    }
    Some(clock(libc::CLOCK_BOOTTIME)? - clock(libc::CLOCK_MONOTONIC)?)
}
pub(crate) fn battery_snapshot(rows: &Rows) -> Rows {
    rows.iter()
        .filter(|m| {
            m.id.starts_with("Battery ")
                && ["Status", "capacity", "energy_now"]
                    .iter()
                    .any(|key| m.id.ends_with(key))
        })
        .cloned()
        .collect()
}
pub fn session(old: &Rows, r: &mut Rows, dt: f64) {
    #[cfg(target_os = "linux")]
    let source = "Δ (CLOCK_BOOTTIME − CLOCK_MONOTONIC) with adjacent battery samples";
    #[cfg(target_os = "macos")]
    let source = "Continuous clock minus awake clock with adjacent battery samples";
    #[cfg(windows)]
    let source = "GetTickCount64 minus QueryUnbiasedInterruptTime with adjacent battery samples";
    add(
        r,
        "Sleep · Session duration",
        Some(format!("{dt:.1}")),
        "s",
        source,
        "Calculated",
    );
    for m in old
        .iter()
        .filter(|m| m.id.starts_with("Battery ") && m.id.ends_with("· Status"))
    {
        let prefix = m.id.trim_end_matches("Status");
        let get = |rows: &Rows, key: &str| {
            rows.iter()
                .find(|x| x.id == format!("{prefix}{key}"))
                .and_then(|x| x.value.clone())
        };
        if let (Some(a), Some(b)) = (get(old, "capacity"), get(r, "capacity")) {
            add(
                r,
                &format!("Sleep · Session {prefix}charge"),
                Some(format!("{a} → {b}")),
                "%",
                source,
                "Estimated",
            )
        }
        if [old, &*r]
            .iter()
            .all(|rows| get(rows, "Status").as_deref() == Some("Discharging"))
        {
            let energy = |rows: &Rows| get(rows, "energy_now")?.parse::<f64>().ok();
            if let (Some(a), Some(b)) = (energy(old), energy(r)) {
                if a >= b {
                    add(
                        r,
                        &format!("Sleep · Session {prefix}loss"),
                        Some(format!("{:.3}", a - b)),
                        "Wh",
                        source,
                        "Estimated",
                    );
                    if dt >= 300. {
                        add(
                            r,
                            &format!("Sleep · Session {prefix}mean"),
                            Some(format!("{:.3}", (a - b) * 3600. / dt)),
                            "W",
                            source,
                            "Estimated",
                        )
                    }
                }
            }
        }
    }
    #[cfg(target_os = "linux")]
    raw(
        r,
        "Sleep · Session possible IRQ",
        "/sys/power/pm_wakeup_irq",
    );
}
#[test]
fn overnight() {
    let mut a = vec![];
    add(
        &mut a,
        "Battery A · Status",
        Some("Discharging".into()),
        "",
        "fixture",
        "Measured",
    );
    add(
        &mut a,
        "Battery A · energy_now",
        Some("40".into()),
        "Wh",
        "fixture",
        "Measured",
    );
    let mut b = a.clone();
    b[1].value = Some("36".into());
    session(&a, &mut b, 28800.);
    assert!(b
        .iter()
        .any(|x| x.unit == "W" && x.value.as_deref() == Some("0.500")))
}
