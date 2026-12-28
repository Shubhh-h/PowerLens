pub mod battery;
pub mod compute;
pub mod inventory;
pub mod platform;
pub mod sensor;
#[derive(Default)]
pub struct Monitor {
    packs: battery::Packs,
    cpu: compute::Compute,
    last: Option<(f64, sensor::Rows)>,
    rapl: Option<(std::time::Instant, f64)>,
}
impl Monitor {
    pub fn sample(&mut self) -> sensor::Rows {
        let mut r = vec![];
        let sleep = platform::suspended();
        let previous = self.last.take();
        let gap = previous
            .as_ref()
            .and_then(|(a, _)| sleep.map(|b| b - a))
            .filter(|d| *d > 1.);
        if gap.is_some() {
            *self = Self::default()
        }
        inventory::inventory(&mut r);
        sensor::add(
            &mut r,
            "AC · UPower on battery",
            inventory::on_battery().ok().map(|x| x.to_string()),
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
        self.cpu.scan(&mut r);
        platform::devices(&mut r);
        if let (Some(dt), Some((_, old))) = (gap, previous) {
            platform::session(&old, &mut r, dt)
        }
        self.last = sleep.map(|s| {
            (
                s,
                r.iter()
                    .filter(|m| m.id.starts_with("Battery "))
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
