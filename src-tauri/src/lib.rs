pub mod battery;
pub mod compute;
pub mod inventory;
pub mod sensor;
#[derive(Default)]
pub struct Monitor {
    packs: battery::Packs,
    cpu: compute::Compute,
}
impl Monitor {
    pub fn sample(&mut self) -> sensor::Rows {
        let mut r = vec![];
        inventory::inventory(&mut r);
        battery::batteries(
            "/sys/class/power_supply",
            &mut r,
            &mut self.packs,
            sensor::now(),
        );
        self.cpu.scan(&mut r);
        r
    }
}
