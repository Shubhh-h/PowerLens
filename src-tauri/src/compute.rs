use crate::sensor::*;
use std::collections::HashMap;
#[derive(Default)]
pub struct Compute {
    prev: HashMap<String, (u64, u64)>,
    states: HashMap<String, String>,
}
impl Compute {
    fn delta(&mut self, r: &mut Rows, id: &str, a: u64, b: u64, p: &str) -> Option<u64> {
        let (x, y) = self.prev.insert(id.into(), (a, b))?;
        let busy = a.checked_sub(x)?;
        let total = busy + b.checked_sub(y)?;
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
    pub fn scan(&mut self, r: &mut Rows) {
        let mut ticks = None;
        for line in read("/proc/stat")
            .unwrap_or_default()
            .lines()
            .take_while(|l| l.starts_with("cpu"))
        {
            let mut fields = line.split_whitespace();
            let key = fields.next().unwrap();
            let v: Vec<u64> = fields.take(8).filter_map(|x| x.parse().ok()).collect();
            if v.len() < 5 {
                continue;
            }
            let idle = v[3] + v[4];
            let dt = self.delta(
                r,
                &format!("CPU · {key}"),
                v.iter().sum::<u64>() - idle,
                idle,
                "/proc/stat Δ ticks",
            );
            if key == "cpu" {
                ticks = dt
            }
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
        let nodes = self.graphics(r, "/sys/bus/pci/devices");
        self.processes(r, ticks, nodes);
    }
    fn graphics(&mut self, r: &mut Rows, root: &str) -> Vec<(String, String)> {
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
            if let Some(s) = raw(r, &format!("{id} · State"), &format!("{pm}/runtime_status")) {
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
            if let (Some(a), Some(b)) = (counter("active"), counter("suspended")) {
                add(
                    r,
                    &format!("{id} · Active time"),
                    Some(a.to_string()),
                    "ms",
                    &pm,
                    "Measured",
                );
                self.delta(r, &format!("{id} · Active share"), a, b, &pm);
            }
            for node in files(&format!("{p}/drm")) {
                if node.starts_with("card") {
                    for connector in files(&format!("{p}/drm/{node}"))
                        .iter()
                        .filter(|x| x.starts_with(&format!("{node}-")))
                    {
                        raw(
                            r,
                            &format!("{id} · Output {connector}"),
                            &format!("{p}/drm/{node}/{connector}/enabled"),
                        );
                    }
                }
                nodes.push((format!("/dev/dri/{node}"), id.clone()))
            }
        }
        self.states.retain(|k, _| seen.contains(k));
        self.prev
            .retain(|k, _| !k.starts_with("GPU ") || seen.iter().any(|id| k.starts_with(id)));
        nodes
    }
    fn processes(&mut self, r: &mut Rows, ticks: Option<u64>, nodes: Vec<(String, String)>) {
        let mut io = vec![];
        let mut top = vec![];
        let mut current = HashMap::new();
        for pid in files("/proc")
            .into_iter()
            .filter(|x| x.parse::<u32>().is_ok())
        {
            let path = format!("/proc/{pid}");
            let Ok(stat) = read(&format!("{path}/stat")) else {
                continue;
            };
            let Some((head, tail)) = stat.rsplit_once(") ") else {
                continue;
            };
            let f: Vec<_> = tail.split_whitespace().collect();
            if f.len() < 20 {
                continue;
            }
            let name = head.split_once('(').map(|x| x.1).unwrap_or("?");
            let label = format!("App {name} ({pid})");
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
            let key = format!("pid{pid}-{}", f[19]);
            let cpu =
                f[11].parse::<u64>().unwrap_or_default() + f[12].parse::<u64>().unwrap_or_default();
            if let (Some(dt), Some((old, _))) = (ticks, self.prev.get(&key)) {
                if cpu > *old {
                    top.push((cpu - *old, dt, label.clone()))
                }
            }
            current.insert(key.clone(), (cpu, 0));
            if let Ok(stats) = read(&format!("{path}/io")) {
                let get = |prefix: &str| {
                    stats
                        .lines()
                        .find_map(|l| l.strip_prefix(prefix)?.trim().parse::<u64>().ok())
                };
                if let Some(bytes) = get("read_bytes:")
                    .zip(get("write_bytes:"))
                    .and_then(|(a, b)| a.checked_add(b))
                {
                    let io_key = format!("{key}:io");
                    if let Some((old, _)) = self.prev.get(&io_key) {
                        if bytes > *old {
                            io.push((bytes - *old, label.clone()))
                        }
                    }
                    current.insert(io_key, (bytes, 0));
                }
            }
            if !nodes.is_empty() {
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
                        &format!("{label} · Handle {gpu}"),
                        Some("Open".into()),
                        "",
                        &format!("{path}/fd"),
                        "Measured",
                    )
                }
            }
        }
        self.prev.retain(|k, _| !k.starts_with("pid"));
        self.prev.extend(current);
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
#[test]
fn suspended_fixture() {
    let base = std::env::temp_dir().join(format!("gpu-test-{}", std::process::id()));
    std::fs::create_dir(&base).unwrap();
    let mut c = Compute::default();
    let mut r = vec![];
    let root = base.to_str().unwrap();
    c.graphics(&mut r, root);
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
    c.graphics(&mut r, root);
    std::fs::write(gpu.join("power/runtime_suspended_time"), "40").unwrap();
    c.graphics(&mut r, root);
    assert!(r
        .iter()
        .any(|m| m.id.contains("NVIDIA") && m.value.as_deref() == Some("suspended")));
    assert!(r
        .iter()
        .any(|m| m.id.ends_with("Active share") && m.value.as_deref() == Some("0.00")));
    std::fs::remove_dir_all(&base).unwrap();
    c.graphics(&mut vec![], root);
    assert!(c.states.is_empty())
}
