use crate::sensor::*;
use std::collections::{HashMap, VecDeque};
#[derive(Default)]
pub struct Pack {
    status: String,
    energy: VecDeque<(u64, f64)>,
    nominal: bool,
    rates: VecDeque<f64>,
    last_rate: Option<u64>,
}
pub type Packs = HashMap<String, Pack>;
pub fn health(full: f64, design: f64) -> Option<f64> {
    let h = 100. * full / design;
    (h > 0. && h <= 150.).then_some(h)
}
pub fn batteries(root: &str, r: &mut Rows, packs: &mut Packs, t: u64) {
    let devices = files(root);
    packs.retain(|k, _| devices.contains(k));
    for name in devices {
        let p = format!("{root}/{name}");
        let kind = read(&format!("{p}/type")).unwrap_or_default();
        if kind != "Battery" {
            packs.remove(&name);
            if kind == "Mains" || kind.contains("USB") {
                number(
                    r,
                    &format!("AC · {name} online"),
                    &format!("{p}/online"),
                    "",
                    1.,
                    1.,
                );
            }
            continue;
        }
        let id = |k: &str| format!("Battery {name} · {k}");
        if read(&format!("{p}/present")).as_deref() == Ok("0") {
            packs.remove(&name);
            continue;
        }
        let b = packs.entry(name.clone()).or_default();
        let status = raw(r, &id("Status"), &format!("{p}/status")).unwrap_or_default();
        if status != b.status {
            *b = Pack {
                status: status.clone(),
                ..Default::default()
            }
        }
        for k in ["manufacturer", "model_name", "technology"] {
            raw(r, &id(k), &format!("{p}/{k}"));
        }
        let mut n =
            |k: &str, u: &str, s: f64, max: f64| number(r, &id(k), &format!("{p}/{k}"), u, s, max);
        n("capacity", "%", 1., 100.);
        n("cycle_count", "cycles", 1., 1e6);
        let v = n("voltage_now", "V", 1e6, 100.);
        let i = n("current_now", "A", 1e6, 200.);
        let full = n("energy_full", "Wh", 1e6, 2000.);
        let design = n("energy_full_design", "Wh", 1e6, 2000.);
        let mut e = n("energy_now", "Wh", 1e6, 2000.);
        let w = n("power_now", "W", 1e6, 2000.);
        let mut caps = full.zip(design);
        let mut method = "energy_full / energy_full_design";
        if caps.is_none() {
            caps = n("charge_full", "Ah", 1e6, 500.).zip(n("charge_full_design", "Ah", 1e6, 500.));
            method = "charge_full / charge_full_design"
        }
        let nominal = e.is_none();
        if nominal != b.nominal {
            b.energy.clear();
            b.nominal = nominal;
        }
        if e.is_none() {
            e = n("charge_now", "Ah", 1e6, 500.)
                .zip(n("voltage_min_design", "V", 1e6, 100.))
                .map(|(a, v)| a * v);
            if let Some(x) = e {
                add(
                    r,
                    &id("Nominal energy"),
                    Some(x.to_string()),
                    "Wh",
                    "charge_now × design voltage",
                    "Estimated",
                )
            }
        }
        if let Some(h) = caps.and_then(|(f, d)| health(f, d)) {
            add(
                r,
                &id("Health"),
                Some(format!("{h:.1}")),
                "%",
                method,
                "Calculated",
            )
        }
        let sign = match status.as_str() {
            "Discharging" => 1.,
            "Charging" => -1.,
            _ => continue,
        };
        let mut rate = w
            .filter(|v| *v > 0.)
            .map(|x| (x, "power_now", "Measured"))
            .or_else(|| {
                v.zip(i)
                    .filter(|(v, i)| *v > 0. && *i > 0.)
                    .map(|(a, b)| (a * b, "voltage_now × current_now", "Calculated"))
            });
        // Keep the most recent observation at least one minute old. A
        // single resetting anchor would leave every intermediate scan blank.
        // Do not bridge a missing input, a clock reset or a long pause.
        if let Some(x) = e {
            if b.energy
                .back()
                .is_some_and(|(last, _)| t < *last || t - last > 125)
            {
                b.energy.clear();
                b.rates.clear();
            }
            if b.energy.back().is_some_and(|(last, _)| t == *last) {
                b.energy.pop_back();
            }
            b.energy.push_back((t, x));
            while b.energy.get(1).is_some_and(|(start, _)| t - start >= 60) {
                b.energy.pop_front();
            }
            if let Some(&(start, old)) = b.energy.front() {
                let dt = t - start;
                if rate.is_none() && (60..=125).contains(&dt) {
                    let power = (old - x) * sign * 3600. / dt as f64;
                    if power > 0. && power < 1000. {
                        rate = Some((power, "Δ energy / elapsed time", "Estimated"));
                    }
                }
            }
        } else {
            b.energy.clear();
        }
        if b.last_rate
            .is_some_and(|start| t.saturating_sub(start) > 125)
        {
            b.rates.clear();
        }
        if let Some((power, source, quality)) = rate {
            b.last_rate = Some(t);
            add(
                r,
                &id("Flow"),
                Some(format!("{power:.3}")),
                "W",
                &format!("{p} · {source}"),
                quality,
            );
            b.rates.push_back(power);
            if b.rates.len() > 12 {
                b.rates.pop_front();
            }
        }
        if rate.is_none() {
            add(
                r,
                &id("Flow"),
                None,
                "W",
                "No positive flow reading · waiting for a change in energy over ≥60 s",
                "Unavailable",
            )
        }
        if sign > 0. && b.rates.len() >= 3 {
            let avg = b.rates.iter().sum::<f64>() / b.rates.len() as f64;
            if let Some(x) = e.filter(|_| avg > 0.) {
                add(
                    r,
                    &id("Remaining"),
                    Some(format!("{:.2}", x / avg)),
                    "h",
                    "Energy / mean of up to 12 flow samples",
                    "Estimated",
                )
            }
        }
    }
}
