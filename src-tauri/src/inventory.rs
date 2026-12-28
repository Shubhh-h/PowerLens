use crate::sensor::*;
pub fn inventory(r: &mut Rows) {
    for (id, path, key) in [
        ("Distribution", "/etc/os-release", "PRETTY_NAME="),
        ("CPU model", "/proc/cpuinfo", "model name"),
        ("Vendor", "/proc/cpuinfo", "vendor_id"),
        ("Memory", "/proc/meminfo", "MemTotal:"),
    ] {
        let val = read(path).ok().and_then(|s| {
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
    for (id, p) in [
        ("System · Kernel", "/proc/sys/kernel/osrelease"),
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
pub fn on_battery() -> Result<bool, dbus::Error> {
    use dbus::blocking::{stdintf::org_freedesktop_dbus::Properties, Connection};
    let bus = Connection::new_system()?;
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
