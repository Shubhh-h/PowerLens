//! Read-only Windows and macOS providers. No GPU management APIs or subprocesses.
//! Keep per-process queries on the views that explicitly need them.
use crate::{platform, sensor::*, Profile};
use starship_battery::{
    units::{
        electric_potential::volt, energy::watt_hour, power::watt, ratio::percent,
        thermodynamic_temperature::degree_celsius, time::hour,
    },
    Battery, Manager, State, Technology,
};
use sysinfo::{MemoryRefreshKind, ProcessRefreshKind, ProcessesToUpdate, System};

#[cfg(windows)]
const SOURCE: &str = "Windows battery class driver";
#[cfg(target_os = "macos")]
const SOURCE: &str = "IOKit power source";

#[derive(Default)]
pub struct Monitor {
    system: System,
    inventory: Rows,
    cpu_ready: bool,
    tasks_ready: bool,
    previous: Option<(f64, Rows)>,
}

impl Monitor {
    pub fn sample(&mut self) -> Rows {
        self.sample_for(Profile::Overview)
    }
    pub fn sample_for(&mut self, profile: Profile) -> Rows {
        let mut r = Vec::with_capacity(48);
        let sleep = suspended();
        let previous = self.previous.take();
        let gap = previous
            .as_ref()
            .and_then(|(a, _)| sleep.map(|b| b - a))
            .filter(|d| *d > 1.);
        if gap.is_some() {
            *self = Self::default()
        }

        self.system.refresh_cpu_usage();
        let cpus = self.system.cpus();
        if self.cpu_ready && !cpus.is_empty() {
            percent_load(&mut r, "CPU · cpu", self.system.global_cpu_usage());
            for (index, cpu) in cpus.iter().enumerate() {
                percent_load(&mut r, &format!("CPU · cpu{index}"), cpu.cpu_usage());
            }
        }
        self.cpu_ready = !cpus.is_empty();
        if profile != Profile::Background {
            if self.inventory.is_empty() {
                self.identify()
            }
            r.extend_from_slice(&self.inventory);
        }
        if profile == Profile::Detail {
            self.processes(&mut r)
        } else if self.tasks_ready {
            // Release process names and counters as soon as the detail view closes.
            self.system = System::new();
            self.system.refresh_cpu_usage();
            self.tasks_ready = false;
        }
        batteries(&mut r);
        if let (Some(dt), Some((_, ref old))) = (gap, previous) {
            platform::session(old, &mut r, dt);
        }
        self.previous = sleep.map(|t| (t, platform::battery_snapshot(&r)));
        r
    }
    fn identify(&mut self) {
        self.system
            .refresh_memory_specifics(MemoryRefreshKind::nothing().with_ram());
        let cpu = self.system.cpus().first();
        let ram = self.system.total_memory();
        for (name, value) in [
            ("Distribution", System::long_os_version()),
            ("Kernel", System::kernel_version()),
            ("Architecture", Some(System::cpu_arch())),
            ("CPU model", cpu.map(|c| c.brand().trim().to_string())),
            ("Vendor", cpu.map(|c| c.vendor_id().trim().to_string())),
            ("Memory", (ram > 0).then(|| format!("{} kB", ram / 1024))),
        ] {
            add(
                &mut self.inventory,
                &format!("System · {name}"),
                value.filter(|s| !s.is_empty()),
                "",
                "Operating system via sysinfo",
                "Measured",
            );
        }
        // Missing capabilities are explicit and never counted as hardware faults.
        for name in [
            "GPU · Runtime power",
            "Display · Brightness",
            "Thermal · CPU temperature",
        ] {
            add(
                &mut self.inventory,
                name,
                None,
                "",
                "No passive provider on this platform",
                "Unsupported",
            );
        }
    }

    fn processes(&mut self, r: &mut Rows) {
        let cpus = self.system.cpus().len().max(1) as f32;
        self.system.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing().with_cpu().with_disk_usage(),
        );
        if !self.tasks_ready {
            self.tasks_ready = true;
            return;
        }
        let mut cpu = vec![];
        let mut io = vec![];
        for (pid, p) in self.system.processes() {
            let load = p.cpu_usage() / cpus;
            let disk = p.disk_usage();
            let bytes = disk.read_bytes.saturating_add(disk.written_bytes);
            let label = || format!("App {} ({pid})", p.name().to_string_lossy());
            if load.is_finite() && load > 0. {
                cpu.push((load, label()))
            }
            if bytes > 0 {
                io.push((bytes, label()))
            }
        }
        cpu.sort_unstable_by(|a, b| b.0.total_cmp(&a.0));
        for (v, id) in cpu.into_iter().take(10) {
            percent_load(r, &format!("{id} · CPU"), v)
        }
        io.sort_unstable_by(|a, b| b.cmp(a));
        for (v, id) in io.into_iter().take(8) {
            add(
                r,
                &format!("{id} · Disk read + write"),
                Some(v.to_string()),
                "B",
                "Operating system process I/O counters via sysinfo",
                "Calculated",
            );
        }
    }
}

fn percent_load(r: &mut Rows, id: &str, load: f32) {
    if load.is_finite() && load >= 0. {
        add(
            r,
            id,
            Some(format!("{:.2}", load.min(100.))),
            "%",
            "Operating system CPU time deltas via sysinfo",
            "Calculated",
        );
    }
}

fn batteries(r: &mut Rows) {
    let mut found = false;
    let mut failed = false;
    match Manager::new().and_then(|m| m.batteries()) {
        Ok(iter) => {
            for (i, result) in iter.enumerate() {
                match result {
                    Ok(b) => {
                        pack(r, &b, i);
                        found = true;
                    }
                    Err(_) => failed = true,
                }
            }
        }
        Err(_) => failed = true,
    }
    if failed {
        add(
            r,
            "System · Battery access",
            None,
            "",
            SOURCE,
            "Unavailable",
        );
        r.last_mut().unwrap().error =
            Some("A battery could not be read. Check the system battery indicator.".into());
    }
    #[cfg(windows)]
    windows_power(r, found);
    #[cfg(target_os = "macos")]
    if found {
        // This is an inference from the reported pack state, not a mains meter.
        let power = r.iter().find(|m| m.id.ends_with("· Status")).and_then(|m| {
            match m.value.as_deref()? {
                "Discharging" => Some("0"),
                "Charging" | "Full" | "Not charging" => Some("1"),
                _ => None,
            }
        });
        add(
            r,
            "AC · Adapter online",
            power.map(str::to_owned),
            "",
            SOURCE,
            "Estimated",
        );
    }
}
fn pack(r: &mut Rows, b: &Battery, index: usize) {
    let id = |key: &str| format!("Battery BAT{index} · {key}");
    let state = match b.state() {
        State::Charging => "Charging",
        State::Discharging => "Discharging",
        State::Full => "Full",
        State::Empty => "Empty",
        State::Paused => "Not charging",
        State::Unknown => "Unknown",
    };
    add(r, &id("Status"), Some(state.into()), "", SOURCE, "Measured");
    for (key, val) in [("model_name", b.model()), ("manufacturer", b.vendor())] {
        if let Some(s) = val.filter(|v| !v.trim().is_empty()) {
            add(r, &id(key), Some(s.trim().into()), "", SOURCE, "Measured")
        }
    }
    if b.technology() != Technology::Unknown {
        add(
            r,
            &id("technology"),
            Some(b.technology().to_string()),
            "",
            SOURCE,
            "Measured",
        )
    }
    if let Some(v) = b.cycle_count() {
        add(
            r,
            &id("cycle_count"),
            Some(v.to_string()),
            "cycles",
            SOURCE,
            "Measured",
        )
    }
    let derived = if cfg!(target_os = "macos") {
        "Estimated"
    } else {
        "Measured"
    };
    let mut reading = |key: &str, unit: &str, value: f32, min: f32, max: f32, kind: &str| {
        let valid = value.is_finite() && (min..=max).contains(&value);
        add(
            r,
            &id(key),
            valid.then(|| format!("{value:.4}")),
            unit,
            SOURCE,
            if valid { kind } else { "Unavailable" },
        );
    };
    let full = b.energy_full().get::<watt_hour>();
    let design = b.energy_full_design().get::<watt_hour>();
    reading(
        "energy_now",
        "Wh",
        b.energy().get::<watt_hour>(),
        0.,
        2000.,
        derived,
    );
    reading("energy_full", "Wh", full, 0.001, 2000., derived);
    reading("energy_full_design", "Wh", design, 0.001, 2000., derived);
    reading(
        "voltage_now",
        "V",
        b.voltage().get::<volt>(),
        0.001,
        100.,
        "Measured",
    );
    reading(
        "capacity",
        "%",
        b.state_of_charge().get::<percent>(),
        0.,
        100.01,
        "Calculated",
    );
    if design > 0. && full > 0. {
        reading(
            "Health",
            "%",
            100. * full / design,
            0.01,
            150.,
            "Calculated",
        )
    }
    if matches!(b.state(), State::Charging | State::Discharging) {
        reading(
            "Flow",
            "W",
            b.energy_rate().get::<watt>().abs(),
            0.001,
            2000.,
            derived,
        );
    }
    if let Some(t) = b.temperature() {
        reading(
            "Temperature",
            "°C",
            t.get::<degree_celsius>(),
            -60.,
            160.,
            "Measured",
        )
    }
    if b.state() == State::Discharging {
        if let Some(t) = b.time_to_empty() {
            reading("Remaining", "h", t.get::<hour>(), 0., 1000., "Estimated")
        }
    }
    if b.state() == State::Charging {
        if let Some(t) = b.time_to_full() {
            reading("Until full", "h", t.get::<hour>(), 0., 1000., "Estimated")
        }
    }
}

#[cfg(windows)]
fn windows_power(r: &mut Rows, found: bool) {
    use windows_sys::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
    let mut status = SYSTEM_POWER_STATUS::default();
    // SAFETY: the buffer is a writable SYSTEM_POWER_STATUS for the duration of the call.
    if unsafe { GetSystemPowerStatus(&mut status) } == 0 {
        return;
    }
    let source = "GetSystemPowerStatus";
    if status.ACLineStatus <= 1 {
        add(
            r,
            "AC · Adapter online",
            Some(status.ACLineStatus.to_string()),
            "",
            source,
            "Measured",
        );
    }
    // Some battery class devices only report a relative capacity.
    if !found && status.BatteryLifePercent <= 100 && status.BatteryFlag & 128 == 0 {
        let state = if status.BatteryFlag & 8 != 0 {
            "Charging"
        } else if status.ACLineStatus == 0 {
            "Discharging"
        } else if status.BatteryLifePercent == 100 {
            "Full"
        } else {
            "Unknown"
        };
        add(
            r,
            "Battery System · Status",
            Some(state.into()),
            "",
            source,
            "Estimated",
        );
        add(
            r,
            "Battery System · capacity",
            Some(status.BatteryLifePercent.to_string()),
            "%",
            source,
            "Measured",
        );
    }
}

#[cfg(windows)]
fn suspended() -> Option<f64> {
    use windows_sys::Win32::System::{
        SystemInformation::GetTickCount64, WindowsProgramming::QueryUnbiasedInterruptTime,
    };
    let mut awake = 0;
    // SAFETY: the output is a writable u64. GetTickCount64 takes no pointers.
    unsafe {
        if QueryUnbiasedInterruptTime(&mut awake) == 0 {
            return None;
        }
        Some(GetTickCount64() as f64 / 1000. - awake as f64 / 1e7)
    }
}
#[cfg(target_os = "macos")]
fn suspended() -> Option<f64> {
    fn clock(id: libc::clockid_t) -> Option<f64> {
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
    Some(clock(libc::CLOCK_MONOTONIC_RAW)? - clock(libc::CLOCK_UPTIME_RAW)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn no_unbounded_cpu_values() {
        let mut rows = Rows::new();
        for load in [-1., f32::NAN, 32.5, 110.] {
            percent_load(&mut rows, "CPU · cpu", load)
        }
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[1].value.as_deref(), Some("100.00"));
    }
    #[test]
    fn basic_scan() {
        let mut monitor = Monitor::default();
        let scan = monitor.sample();
        assert!(scan.iter().any(|m| m.id == "System · Distribution"));
        assert!(!scan
            .iter()
            .any(|m| m.id == "CPU · cpu" || m.id.contains("serial")));
        assert!(scan
            .iter()
            .any(|m| m.id == "GPU · Runtime power" && m.status == "Unsupported"));
        assert!(suspended().is_some());
    }
}
