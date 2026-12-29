use crate::{sensor::*, Profile};
use std::{collections::HashMap, fmt::Write, io::Read};
#[derive(Default)]
pub struct Compute {
    prev: HashMap<String, (u64, u64)>,
    states: HashMap<String, String>,
    tasks: HashMap<(u32, u64), Task>,
}

#[derive(Default)]
struct Task {
    ticks: u64,
    disk: Option<u64>,
}
impl Compute {
    fn delta(&mut self, r: &mut Rows, id: &str, a: u64, b: u64, p: &str) -> Option<u64> {
        let (x, y) = self.prev.insert(id.into(), (a, b))?;
        let busy = a.checked_sub(x)?;
        let total = busy.checked_add(b.checked_sub(y)?)?;
        if total > 0 {
            add(
                r,
                id,
                Some(format!("{:.2}", 100. * busy as f64 / total as f64)),
                "%",
                p,
                "Calculated",
            );
            Some(total)
        } else {
            None
        }
    }
    pub fn scan(&mut self, r: &mut Rows, profile: Profile) {
        let mut ticks = None;
        for line in read("/proc/stat")
            .unwrap_or_default()
            .lines()
            .take_while(|l| l.starts_with("cpu"))
        {
            let mut fields = line.split_whitespace();
            let key = fields.next().unwrap();
            let mut counters = [0u64; 8];
            let mut count = 0;
            for (dst, field) in counters.iter_mut().zip(fields) {
                let Ok(value) = field.parse() else { break };
                *dst = value;
                count += 1;
            }
            if count < 5 {
                continue;
            }
            let idle = counters[3] + counters[4];
            let dt = self.delta(
                r,
                &format!("CPU · {key}"),
                counters.iter().sum::<u64>() - idle,
                idle,
                "/proc/stat Δ ticks",
            );
            if key == "cpu" {
                ticks = dt
            }
        }
        if profile == Profile::Background {
            self.graphics(r, "/sys/bus/pci/devices", false);
            self.tasks.clear();
            return;
        }
        for k in [
            "scaling_governor",
            "energy_performance_preference",
            "scaling_driver",
        ] {
            raw(
                r,
                &format!("CPU · {k}"),
                &format!("/sys/devices/system/cpu/cpu0/cpufreq/{k}"),
            );
        }
        number(
            r,
            "CPU · CPU0 frequency",
            "/sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq",
            "MHz",
            1000.,
            20000.,
        );
        number(
            r,
            "CPU · package throttle count",
            "/sys/devices/system/cpu/cpu0/thermal_throttle/package_throttle_count",
            "",
            1.,
            1e15,
        );
        let idle = "/sys/devices/system/cpu/cpu0/cpuidle";
        for d in files(idle) {
            if let Ok(n) = read(&format!("{idle}/{d}/name")) {
                number(
                    r,
                    &format!("CPU · CPU0 {n}"),
                    &format!("{idle}/{d}/time"),
                    "s",
                    1e6,
                    1e12,
                );
            }
        }
        let nodes = self.graphics(r, "/sys/bus/pci/devices", profile == Profile::Detail);
        self.processes(r, ticks, &nodes, profile == Profile::Detail);
    }
    fn graphics(&mut self, r: &mut Rows, root: &str, map_handles: bool) -> Vec<(String, String)> {
        let mut nodes = vec![];
        let mut seen = vec![];
        for d in files(root) {
            let p = format!("{root}/{d}");
            if !read(&format!("{p}/class"))
                .unwrap_or_default()
                .starts_with("0x03")
            {
                continue;
            }
            let vendor = read(&format!("{p}/vendor")).unwrap_or_default();
            let brand = match vendor.as_str() {
                "0x10de" => "NVIDIA",
                "0x1002" => "AMD",
                "0x8086" => "Intel",
                _ => &vendor,
            };
            let id = format!("GPU {brand} {d}");
            raw(r, &format!("{id} · Device"), &format!("{p}/device"));
            add(
                r,
                &format!("{id} · Driver"),
                std::fs::read_link(format!("{p}/driver"))
                    .ok()
                    .and_then(|s| Some(s.file_name()?.to_str()?.to_owned())),
                "",
                &p,
                "Measured",
            );
            let pm = format!("{p}/power");
            let state = raw(r, &format!("{id} · State"), &format!("{pm}/runtime_status"));
            let active = state.as_deref() == Some("active");
            if let Some(s) = state {
                seen.push(id.clone());
                if let Some(old) = self.states.insert(id.clone(), s.clone()) {
                    if old != s {
                        add(
                            r,
                            &format!("{id} · Transition"),
                            Some(format!("{old} → {s}")),
                            "",
                            &pm,
                            "Measured",
                        )
                    }
                }
            }
            let counter = |key: &str| {
                read(&format!("{pm}/runtime_{key}_time"))
                    .ok()?
                    .parse::<u64>()
                    .ok()
            };
            let share = format!("{id} · Active share");
            if let (Some(a), Some(b)) = (counter("active"), counter("suspended")) {
                add(
                    r,
                    &format!("{id} · Active time"),
                    Some(a.to_string()),
                    "ms",
                    &pm,
                    "Measured",
                );
                self.delta(r, &share, a, b, &pm);
            } else {
                // A missing counter breaks continuity. A later delta must not
                // represent several scans as the most recent interval.
                self.prev.remove(&share);
            }
            if !active && !map_handles {
                continue;
            }
            for node in files(&format!("{p}/drm")) {
                // Only enumerate DRM node names while suspended. Never ask a sleeping
                // or unknown device to report connector state.
                if active && node.starts_with("card") {
                    for connector in files(&format!("{p}/drm/{node}"))
                        .iter()
                        .filter(|x| x.starts_with(&format!("{node}-")))
                    {
                        // A device can suspend during enumeration.
                        if read(&format!("{pm}/runtime_status")).as_deref() != Ok("active") {
                            break;
                        }
                        raw(
                            r,
                            &format!("{id} · Output {connector}"),
                            &format!("{p}/drm/{node}/{connector}/enabled"),
                        );
                    }
                }
                if map_handles {
                    nodes.push((format!("/dev/dri/{node}"), id.clone()))
                }
            }
        }
        self.states.retain(|k, _| seen.contains(k));
        self.prev
            .retain(|k, _| !k.starts_with("GPU ") || seen.iter().any(|id| k.starts_with(id)));
        nodes
    }
    fn processes(
        &mut self,
        r: &mut Rows,
        ticks: Option<u64>,
        nodes: &[(String, String)],
        detail: bool,
    ) {
        let mut io = vec![];
        let mut top = vec![];
        let mut current = HashMap::with_capacity(self.tasks.len());
        // The common path only needs CPU time, PID identity and service names.
        // Do not enumerate descriptors or read per-task I/O on the overview.
        let mut stat = String::with_capacity(1024);
        let mut path = String::with_capacity(32);
        for entry in std::fs::read_dir("/proc").into_iter().flatten().flatten() {
            let Ok(pid) = entry.file_name().to_string_lossy().parse::<u32>() else {
                continue;
            };
            path.clear();
            stat.clear();
            let _ = write!(path, "/proc/{pid}/stat");
            if std::fs::File::open(&path)
                .and_then(|mut file| file.read_to_string(&mut stat))
                .is_err()
            {
                continue;
            }
            path.truncate(path.len() - "/stat".len());
            let Some((name, start, cpu)) = task_stat(&stat) else {
                continue;
            };
            let label = || format!("App {name} ({pid})");
            if matches!(
                name,
                "tlp" | "power-profiles-" | "auto-cpufreq" | "tuned" | "upowerd" | "thermald"
            ) {
                add(
                    r,
                    &format!("System · {name}"),
                    Some("Running".into()),
                    "",
                    &path,
                    "Measured",
                )
            }
            let key = (pid, start);
            let previous = self.tasks.get(&key);
            if let (Some(dt), Some(old)) = (ticks, previous) {
                if cpu > old.ticks {
                    top.push((cpu - old.ticks, dt, label()))
                }
            }
            let disk = if detail { disk_bytes(&path) } else { None };
            if let (Some(old), Some(bytes)) = (previous.and_then(|p| p.disk), disk) {
                if bytes > old {
                    io.push((bytes - old, label()))
                }
            }
            current.insert(key, Task { ticks: cpu, disk });
            if detail && !nodes.is_empty() {
                let mut held = std::collections::BTreeSet::new();
                for fd in std::fs::read_dir(format!("{path}/fd"))
                    .into_iter()
                    .flatten()
                    .flatten()
                    .take(1024)
                {
                    if let Ok(link) = std::fs::read_link(fd.path()) {
                        let s = link.to_string_lossy();
                        if let Some((_, gpu)) = nodes.iter().find(|x| x.0 == s) {
                            held.insert(gpu.clone());
                        } else if s.starts_with("/dev/nvidia") {
                            held.insert("NVIDIA (unmapped)".into());
                        }
                    }
                }
                for gpu in held {
                    add(
                        r,
                        &format!("{} · Handle {gpu}", label()),
                        Some("Open".into()),
                        "",
                        &format!("{path}/fd"),
                        "Measured",
                    )
                }
            }
        }
        self.tasks = current;
        io.sort_unstable_by(|a, b| b.cmp(a));
        for (bytes, label) in io.into_iter().take(8) {
            add(
                r,
                &format!("{label} · Disk read + write"),
                Some(bytes.to_string()),
                "B",
                "/proc PID io Δ since previous scan",
                "Calculated",
            )
        }
        top.sort_unstable_by(|a, b| b.cmp(a));
        for (used, total, label) in top.into_iter().take(10) {
            add(
                r,
                &format!("{label} · CPU"),
                Some(format!("{:.2}", 100. * used as f64 / total as f64)),
                "%",
                "/proc PID stat Δ / all CPU ticks",
                "Calculated",
            )
        }
    }
}
// comm can include spaces, newlines and ')' characters. Fields 14/15 and
// 22 are utime/stime and starttime. Include the latter to tolerate PID reuse.
fn task_stat(stat: &str) -> Option<(&str, u64, u64)> {
    let (head, tail) = stat.rsplit_once(") ")?;
    let name = head.split_once('(')?.1;
    let mut fields = tail.split_ascii_whitespace();
    let user = fields.nth(11)?.parse::<u64>().ok()?;
    let system = fields.next()?.parse().ok()?;
    let start = fields.nth(6)?.parse().ok()?;
    Some((name, start, user.checked_add(system)?))
}

fn disk_bytes(path: &str) -> Option<u64> {
    let stats = read(&format!("{path}/io")).ok()?;
    let get = |prefix: &str| {
        stats
            .lines()
            .find_map(|line| line.strip_prefix(prefix)?.trim().parse::<u64>().ok())
    };
    get("read_bytes:")?.checked_add(get("write_bytes:")?)
}

#[test]
fn process_stat_fields() {
    assert_eq!(
        task_stat("19 (my ) app) R 1 2 3 4 5 6 7 8 9 10 23 7 0 0 0 0 0 0 556 0"),
        Some(("my ) app", 556, 30))
    );
    assert!(task_stat("12 (gone) S 1").is_none());
}

#[test]
fn suspended_fixture() {
    let base = std::env::temp_dir().join(format!("gpu-test-{}", std::process::id()));
    std::fs::create_dir(&base).unwrap();
    let mut c = Compute::default();
    let mut r = vec![];
    let root = base.to_str().unwrap();
    c.graphics(&mut r, root, false);
    assert!(r.is_empty());
    let gpu = base.join("0000:01:00.0");
    std::fs::create_dir_all(gpu.join("power")).unwrap();
    for (k, v) in [
        ("vendor", "0x10de"),
        ("class", "0x030200"),
        ("power/runtime_status", "suspended"),
        ("power/runtime_active_time", "100"),
        ("power/runtime_suspended_time", "20"),
    ] {
        std::fs::write(gpu.join(k), v).unwrap()
    }
    let connector = gpu.join("drm/card7/card7-eDP-1");
    std::fs::create_dir_all(&connector).unwrap();
    std::fs::write(connector.join("enabled"), "enabled").unwrap();
    c.graphics(&mut r, root, false);
    std::fs::write(gpu.join("power/runtime_suspended_time"), "40").unwrap();
    c.graphics(&mut r, root, false);
    assert!(r
        .iter()
        .any(|m| m.id.contains("NVIDIA") && m.value.as_deref() == Some("suspended")));
    assert!(r
        .iter()
        .any(|m| m.id.ends_with("Active share") && m.value.as_deref() == Some("0.00")));
    assert!(!r.iter().any(|m| m.id.contains("Output")));
    let mut detail = vec![];
    assert_eq!(c.graphics(&mut detail, root, true)[0].0, "/dev/dri/card7");
    assert!(!detail.iter().any(|m| m.id.contains("Output")));
    std::fs::remove_file(gpu.join("power/runtime_active_time")).unwrap();
    c.graphics(&mut vec![], root, false);
    std::fs::write(gpu.join("power/runtime_active_time"), "200").unwrap();
    let mut restored = vec![];
    c.graphics(&mut restored, root, false);
    assert!(!restored.iter().any(|m| m.id.ends_with("Active share")));
    std::fs::write(gpu.join("power/runtime_status"), "unsupported").unwrap();
    c.graphics(&mut r, root, false);
    assert!(!r.iter().any(|m| m.id.contains("Output")));
    std::fs::write(gpu.join("power/runtime_status"), "active").unwrap();
    c.graphics(&mut r, root, false);
    assert!(r
        .iter()
        .any(|m| m.id.contains("Output") && m.value.as_deref() == Some("enabled")));
    std::fs::remove_dir_all(&base).unwrap();
    c.graphics(&mut vec![], root, false);
    assert!(c.states.is_empty())
}
