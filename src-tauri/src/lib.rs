pub mod battery;
pub mod compute;
pub mod inventory;
pub mod platform;
pub mod sensor;
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Profile {
    Overview,
    Detail,
    Background,
}
#[derive(Default)]
pub struct Monitor {
    bus: Option<dbus::blocking::Connection>,
    packs: battery::Packs,
    cpu: compute::Compute,
    last: Option<(f64, sensor::Rows)>,
    rapl: Option<(std::time::Instant, f64)>,
}
impl Monitor {
    pub fn sample(&mut self) -> sensor::Rows {
        self.sample_for(Profile::Overview)
    }
    pub fn sample_for(&mut self, profile: Profile) -> sensor::Rows {
        let mut r = Vec::with_capacity(128);
        let sleep = platform::suspended();
        let previous = self.last.take();
        let gap = previous
            .as_ref()
            .and_then(|(a, _)| sleep.map(|b| b - a))
            .filter(|d| *d > 1.);
        if gap.is_some() {
            *self = Self::default()
        }
        if profile != Profile::Background {
            inventory::inventory(&mut r);
        }
        if self.bus.is_none() {
            self.bus = dbus::blocking::Connection::new_system().ok();
        }
        let on_battery = self
            .bus
            .as_ref()
            .and_then(|bus| inventory::on_battery(bus).ok());
        if on_battery.is_none() {
            self.bus = None;
        }
        sensor::add(
            &mut r,
            "AC · UPower on battery",
            on_battery.map(|x| x.to_string()),
            "",
            "System bus org.freedesktop.UPower.OnBattery",
            "Measured",
        );
        battery::batteries(
            "/sys/class/power_supply",
            &mut r,
            &mut self.packs,
            sensor::now(),
        );
        self.cpu.scan(&mut r, profile);
        platform::devices(&mut r);
        if let (Some(dt), Some((_, old))) = (gap, previous) {
            platform::session(&old, &mut r, dt)
        }
        self.last = sleep.map(|s| {
            (
                s,
                r.iter()
                    .filter(|m| {
                        m.id.starts_with("Battery ")
                            && ["Status", "capacity", "energy_now"]
                                .iter()
                                .any(|key| m.id.ends_with(key))
                    })
                    .cloned()
                    .collect(),
            )
        });
        let path = "/sys/class/powercap/intel-rapl:0/energy_uj";
        if let Some(j) = sensor::number(&mut r, "CPU · Package energy", path, "J", 1e6, 1e15) {
            let t = std::time::Instant::now();
            if let Some((old, x)) = self.rapl.replace((t, j)) {
                let w = (j - x) / t.duration_since(old).as_secs_f64();
                if (0.0..2000.).contains(&w) {
                    sensor::add(
                        &mut r,
                        "CPU · Package power",
                        Some(format!("{w:.2}")),
                        "W",
                        path,
                        "Calculated",
                    )
                }
            }
        }
        r
    }
}
