#[cfg(target_os = "linux")]
pub mod battery;
#[cfg(target_os = "linux")]
pub mod compute;
#[cfg(target_os = "linux")]
pub mod inventory;
#[cfg(target_os = "linux")]
mod linux;
pub mod platform;
#[cfg(target_os = "linux")]
pub use linux::Monitor;
#[cfg(any(windows, target_os = "macos"))]
mod desktop;
#[cfg(any(windows, target_os = "macos"))]
pub use desktop::Monitor;

pub mod sensor;
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Profile {
    Overview,
    Detail,
    Background,
}
