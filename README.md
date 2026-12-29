<h1 align="center">
  <img src="src-tauri/icons/128x128.png" width="36" height="36" align="absmiddle" alt="">
  PowerLens
</h1>

<p align="center">
  Investigate battery drain, CPU load and GPU sleep without changing your power settings.<br>
  Runs offline on Linux and Windows.
</p>

<p align="center">
  <a href="https://github.com/Shubhh-h/PowerLens/releases/download/v0.2.0/PowerLens_0.2.0_amd64.AppImage"><img src="docs/downloads/linux.svg" width="238" height="62" alt="Download for Linux — AppImage, x86-64"></a>
  <a href="https://github.com/Shubhh-h/PowerLens/releases/download/v0.2.0/PowerLens_0.2.0_x64-setup.exe"><img src="docs/downloads/windows.svg" width="238" height="62" alt="Download for Windows — setup installer, x64"></a>
</p>

<p align="center">
  <a href="https://github.com/Shubhh-h/PowerLens/releases/download/v0.2.0/PowerLens_0.2.0_amd64.deb">Ubuntu / Debian (.deb)</a> ·
  <a href="https://github.com/Shubhh-h/PowerLens/releases/download/v0.2.0/powerlens-bin-0.2.0-1-x86_64.pkg.tar.zst">Arch / EndeavourOS (.pkg.tar.zst)</a>
</p>

<p align="center">
  <a href="#installation">Install</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#platform-support">Platform support</a> ·
  <a href="https://github.com/Shubhh-h/PowerLens/releases/tag/v0.2.0">v0.2.0 release notes</a>
</p>

[![PowerLens Overview showing battery health, processor load, an active Intel GPU and a suspended NVIDIA GPU](docs/dashboard.png)](docs/overview.png)

## Installation

Choose **one** package for your 64-bit Intel or AMD computer. The commands below assume your terminal is open in the folder containing the download. Use your regular account to run PowerLens.

The [v0.2.0 packages](https://github.com/Shubhh-h/PowerLens/releases/tag/v0.2.0) are unsigned. You can check a download against the published [SHA256SUMS](https://github.com/Shubhh-h/PowerLens/releases/download/v0.2.0/SHA256SUMS) before running it.

<details>
<summary>Verify a download on Linux or Windows</summary>

On Linux, save `SHA256SUMS` beside your package and run the following command. Look for `OK` next to the file you downloaded.

```sh
sha256sum --check --ignore-missing SHA256SUMS
```

On Windows, open PowerShell in the download folder and compare the hash below with the installer entry in `SHA256SUMS`. Letter case does not matter.

```powershell
Get-FileHash .\PowerLens_0.2.0_x64-setup.exe -Algorithm SHA256
```

If the hashes differ, discard the file and download it again from the release page.

</details>

### Windows

1. Download the [Windows x64 installer](https://github.com/Shubhh-h/PowerLens/releases/download/v0.2.0/PowerLens_0.2.0_x64-setup.exe).
2. Open `PowerLens_0.2.0_x64-setup.exe` and follow the setup wizard. The app uses the [Microsoft Edge WebView2 Runtime](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution).
3. Open **PowerLens** from the Start menu.

### Linux

**AppImage · Run without installing**

Download the [x86-64 AppImage](https://github.com/Shubhh-h/PowerLens/releases/download/v0.2.0/PowerLens_0.2.0_amd64.AppImage), make it executable and launch it.

```sh
chmod +x PowerLens_0.2.0_amd64.AppImage
./PowerLens_0.2.0_amd64.AppImage
```

<details>
<summary>If the AppImage reports a FUSE error</summary>

Put the AppImage in an empty directory, open a terminal there and run the extracted app.

```sh
./PowerLens_0.2.0_amd64.AppImage --appimage-extract
./squashfs-root/AppRun
```

</details>

**Ubuntu and compatible Debian systems**

Download the [amd64 Debian package](https://github.com/Shubhh-h/PowerLens/releases/download/v0.2.0/PowerLens_0.2.0_amd64.deb), built on Ubuntu 24.04. Use the software installer or run the following command.

```sh
sudo apt install ./PowerLens_0.2.0_amd64.deb
```

**Arch Linux and EndeavourOS**

Download the [x86-64 Arch package](https://github.com/Shubhh-h/PowerLens/releases/download/v0.2.0/powerlens-bin-0.2.0-1-x86_64.pkg.tar.zst) and install it with pacman.

```sh
sudo pacman -U ./powerlens-bin-0.2.0-1-x86_64.pkg.tar.zst
```

After installing either distribution package, open **PowerLens** from the application menu or run `powerlens` in a terminal.

## Screenshots

Select a screenshot to open it at full size. These views replay readings recorded on an EndeavourOS laptop running Hyprland. Processor load covers the entire computer.

| Issues | Sensor Doctor |
| --- | --- |
| [![Issues showing why the battery driver cannot report instantaneous power](docs/issues.png)](docs/issues.png) | [![Sensor Doctor showing missing and restricted readings with their sources](docs/sensors.png)](docs/sensors.png) |
| Choose **Errors** for failed readings or history writes. **Review** covers warnings such as battery wear and restricted access. | Expand a reading to inspect its source, status, confidence and timestamp. Press `/` to search and Esc to clear. |

| History | Sleep analysis |
| --- | --- |
| [![History comparing processor activity with battery discharge over time](docs/history.png)](docs/history.png) | [![Sleep analysis before the first recorded suspend, showing available sleep states](docs/sleep.png)](docs/sleep.png) |
| Compare discharge against CPU load. Focus a chart and use the arrow keys to inspect samples. Home and End jump to either end. | Leave PowerLens running across suspend. After the next scan, check for a recorded interval and any available battery readings. |

## Investigate a drain

1. **Start in Overview.** CPU load needs two samples. If your battery driver omits instantaneous power, allow at least a minute while discharging for an estimate. Charging watts describe energy flowing into the battery. A wall meter is needed to measure total AC draw.
2. **Trace a spike.** On Linux, the CPU chart and GPU strips share a time window that grows from one to ten minutes. Expand a GPU row and select **View readings**. Check **Applications** for CPU and disk activity. An open graphics handle alone cannot tell you which process woke a GPU.
3. **Test one change.** Keep workload and brightness steady while unplugged. Record a baseline in **Experiments**, close one optional application and repeat. Keep the view open with a 5–30 second interval. Review comparison warnings before exporting Markdown, JSON or CSV.

See [troubleshooting](PROJECT_STATUS.md#local-troubleshooting) for missing readings and [the benchmark](docs/benchmark-0.2.0.md) for measured overhead and NVIDIA observations.

## Platform support

| Platform | Available in v0.2.0 | Tested on |
| --- | --- | --- |
| Linux x86-64 | Battery, CPU, process activity, memory inventory, sleep, history and experiments. Supported drivers also expose GPU runtime power, temperature, brightness, USB and network readings. | Ubuntu 24.04 CI and EndeavourOS with Hyprland. Package compatibility depends on system libraries. |
| Windows x64 | Battery and AC state, CPU, memory inventory, process CPU and I/O, sleep detection, history and reports. | Windows Server 2025 CI. Physical Windows laptop testing is pending. |

Windows does not yet expose GPU runtime state, CPU temperature or display brightness in PowerLens. Experiments can save runs, but a controlled comparison needs matching brightness readings.

### Record without a window on Linux

With the desktop app closed, run `powerlens --record` after installing a distribution package. For the AppImage, use `./PowerLens_0.2.0_amd64.AppImage --record`. The recorder saves a history sample every ten seconds without loading the WebView or scanning processes. Leave the terminal open. Press Ctrl+C to stop, or open the desktop app to review **History**. The recorder yields to the desktop on its next tick. PowerLens installs no background service.

### Monitoring overhead

Overview defaults to ten-second updates. Live monitoring, Applications and Sensor Doctor request detailed process inspection. Disk counters need two detailed samples. When the WebView reports a hidden window, PowerLens requests 60-second recording without process scanning.

The Linux collector reads PCI runtime counters without opening GPU device nodes or calling vendor management utilities. It skips connector reads on suspended GPUs and devices with an unknown runtime state. The desktop requests software rendering locally. The [Hyprland measurements](docs/benchmark-0.2.0.md) cover both controlled checks and a later GPU wake of unknown origin.

## Build from checkout

Use current stable Rust (at least 1.89), Node.js 24 or later, npm and the [native build tools](https://v2.tauri.app/start/prerequisites/) for your OS. On Linux include pkg-config, D-Bus, SQLite, GTK 3 and WebKitGTK 4.1 development files. On Arch check base-devel, rust, nodejs, npm, webkit2gtk-4.1, gtk3, dbus and sqlite. See the [CI workflow](.github/workflows/ci.yml) for Ubuntu dependencies. Initial dependency downloads and bundling require internet access.

```sh
git clone https://github.com/Shubhh-h/PowerLens.git
cd PowerLens
npm ci
npm run build
cargo build --release --locked --manifest-path src-tauri/Cargo.toml
```

Launch `./src-tauri/target/release/powerlens` on Linux or `.\src-tauri\target\release\powerlens.exe` in Windows PowerShell.

<details>
<summary>Build native packages</summary>

- **Windows** — Run `npx tauri build --ci` on Windows to produce the [NSIS installer](https://v2.tauri.app/distribute/windows-installer/).
- **Ubuntu** — Run `npx tauri build --config packaging/linux.json --bundles deb appimage`. Build on the target distribution or an older compatible base.
- **Arch Linux** — Run `cd packaging && makepkg` from the checkout. To package an existing binary, run `npx tauri bundle --config packaging/linux.json --bundles pacman`, inspect the generated PKGBUILD and run `makepkg` inside `src-tauri/target/release/bundle/pacman`. Standard makepkg metadata includes build paths and the host package list. Use a clean build environment for distribution.

</details>

## How it fits
[PowerTOP](https://github.com/fenrus75/powertop) investigates wakeups and power behavior. [TLP](https://linrunner.de/tlp/) and [auto-cpufreq](https://github.com/AdnanHodzic/auto-cpufreq) manage power policy. [UPower](https://upower.freedesktop.org/) exposes power devices over D-Bus. [Mission Center](https://missioncenter.io/) monitors system resources and [nvtop](https://github.com/Syllo/nvtop) focuses on GPU workloads. PowerLens combines source-level troubleshooting, explicit uncertainty and repeatable manual comparisons in one read-only workflow.

## Privacy and architecture
On Linux, Rust reads sysfs, procfs and the running UPower service. Windows uses native counters and battery providers. Tauri delivers snapshots to a bundled React and Tailwind interface. SQLite stores selected time series under `$XDG_DATA_HOME/org.powerlens.desktop` (normally `~/.local/share/org.powerlens.desktop`). Windows uses the local application data directory under `org.powerlens.desktop`. App names and PIDs appear live only. No telemetry, accounts, automatic tuning or shell execution. Reports and databases are unencrypted. Up to 40 run summaries and preferences live in local WebView storage. Deleting summaries leaves exported files intact.

## Verification and contributions
Run `npm test` and `python3 -m unittest discover -s tools`, then in src-tauri run `cargo test --locked`, `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings`. The optional capture feature opens the actual desktop app, saves its visible WebView after 14 seconds to overview.png in the working directory and exits. Review for private information before sharing.

For Chromium checks after building, see the [offline browser suite](CONTRIBUTING.md#offline-browser-suite).

See [hardware, troubleshooting and roadmap](PROJECT_STATUS.md), [architecture](ARCHITECTURE.md), [interface design](DESIGN.md), [benchmark](BENCHMARK.md), [interview guide](LEARNING_GUIDE.md) and [contributor guide](CONTRIBUTING.md).

The interface includes [Lucide icons](docs/LUCIDE-LICENSE.txt) and a local copy of [Instrument Sans](fonts/OFL.txt). Neither requires a network connection.
