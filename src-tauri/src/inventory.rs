use crate::sensor::*;
// Immutable for a session. Rebuild after resume and keep the original
// observation time. Storage devices and sleep modes remain hot-pluggable.
pub fn identify(r: &mut Rows) {
    let cpuinfo = read("/proc/cpuinfo").ok();
    let release = read("/etc/os-release").ok();
    let memory = read("/proc/meminfo").ok();
    for (id, path, key, content) in [
        (
            "Distribution",
            "/etc/os-release",
            "PRETTY_NAME=",
            release.as_deref(),
        ),
        (
            "CPU model",
            "/proc/cpuinfo",
            "model name",
            cpuinfo.as_deref(),
        ),
        ("Vendor", "/proc/cpuinfo", "vendor_id", cpuinfo.as_deref()),
        ("Memory", "/proc/meminfo", "MemTotal:", memory.as_deref()),
    ] {
        let val = content.and_then(|s| {
            s.lines().find_map(|l| {
                l.strip_prefix(key).map(|v| {
                    v.trim_start_matches([' ', ':', '\t'])
                        .trim_matches('"')
                        .to_string()
                })
            })
        });
        add(r, &format!("System · {id}"), val, "", path, "Measured")
    }
    add(
        r,
        "System · Desktop",
        std::env::var("XDG_CURRENT_DESKTOP").ok(),
        "",
        "XDG_CURRENT_DESKTOP",
        "Measured",
    );
    raw(r, "System · Kernel", "/proc/sys/kernel/osrelease");
}
pub fn devices(r: &mut Rows) {
    for (id, p) in [
        ("Sleep · Modes", "/sys/power/mem_sleep"),
        ("Sleep · States", "/sys/power/state"),
    ] {
        raw(r, id, p);
    }
    for d in files("/sys/block")
        .iter()
        .filter(|d| d.starts_with("sd") || d.starts_with("nvme") || d.starts_with("mmc"))
    {
        raw(
            r,
            &format!("System · {d}"),
            &format!("/sys/block/{d}/device/model"),
        );
    }
}
// Query the unique owner so a missing UPower daemon is never activated.
pub fn on_battery(bus: &dbus::blocking::Connection) -> Result<bool, dbus::Error> {
    use dbus::blocking::stdintf::org_freedesktop_dbus::Properties;
    let timeout = std::time::Duration::from_millis(300);
    let (owner,): (String,) = bus
        .with_proxy("org.freedesktop.DBus", "/org/freedesktop/DBus", timeout)
        .method_call(
            "org.freedesktop.DBus",
            "GetNameOwner",
            ("org.freedesktop.UPower",),
        )?;
    let result = bus
        .with_proxy(owner, "/org/freedesktop/UPower", timeout)
        .get("org.freedesktop.UPower", "OnBattery");
    result
}
