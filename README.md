# PowerLens
PowerLens is an offline desktop app for diagnosing short battery life, heat and graphics devices that stay awake. Start in **Issues**, inspect the reading behind a warning, then test a single change. PowerLens observes your system without changing power settings. Version 0.2.0 is an MIT-licensed preview tested on EndeavourOS with Hyprland.

[Run PowerLens](#run) · [Platform support](#platform-support) · [Performance and NVIDIA checks](docs/benchmark-0.2.0.md) · [Known limitations](PROJECT_STATUS.md)

![PowerLens showing battery health, CPU load and GPU runtime state](docs/overview.png)

Open **Issues → Errors** to find sensor failures and history write errors. **Review** groups missing permissions, battery wear and unusual readings. Each item links its evidence to a recommended check. Sensor Doctor lists individual readings, including unsupported ones.

![Issues with battery evidence and a next check](docs/issues.png)

The screenshots replay a local Linux recording in the production interface. Processor load covers the whole machine. It is separate from PowerLens CPU use.

The CPU plot and graphics strips share a time window that grows from one to ten minutes. Point at the CPU or History chart, or focus it with Tab and step through readings with the arrow keys. Home and End move to the first and last reading. Gaps indicate missing readings or interruptions.

Expand a GPU row for its driver and a count of intervals with active time. Use **View readings** to inspect that device. The missing readings link opens Sensor Doctor. Press `/` to search, filter by group, or use Escape to clear your query.

## Quick start on Linux

For a source build, first check the [build prerequisites](#build-from-checkout). Run these commands as your regular user.

```sh
git clone https://github.com/Shubhh-h/PowerLens.git
cd PowerLens
npm ci
npm run build
cargo build --release --locked --manifest-path src-tauri/Cargo.toml
./src-tauri/target/release/powerlens
```

The first CPU reading needs two samples. If your battery driver omits instantaneous power, allow at least one minute for a discharge estimate. See [troubleshooting](PROJECT_STATUS.md#local-troubleshooting) for unavailable readings.

## Platform support

| Platform | Available in 0.2.0 | Verification |
|---|---|---|
| Linux x86-64 | Battery, CPU, memory inventory, application activity, history, sleep, experiments and driver-dependent diagnostics including PCI runtime power | Run on EndeavourOS with Hyprland. Other distributions need compatible libraries. |
| Windows x64 | Battery and AC state, CPU, memory inventory, process CPU and I/O, sleep detection, history and reports | Portable executable cross-built on Linux. Native testing pending. |
| macOS, Apple silicon and Intel | Battery, inferred AC state, CPU, memory inventory, process CPU and I/O, sleep detection, history and reports | Both release targets type-checked. Native build and testing pending. |

On Windows and macOS, GPU runtime state, CPU temperature and backlight telemetry are unsupported. Brightness matching is required for a controlled comparison, so these machines can save runs but cannot establish a matched pair. USB, network and service detail is Linux-specific. Available sensors depend on the hardware and driver.

## Run

Building from this repository? Start with [Quick start on Linux](#quick-start-on-linux). The following instructions cover separately built local packages.

**Linux** — In the extracted release directory, run `./powerlens` as your normal user on a compatible x86-64 desktop. The native build dynamically links system libraries including WebKitGTK 4.1 and SQLite. For an AppImage on systems without FUSE use an empty directory and run the following.

```sh
./PowerLens_0.2.0_amd64.AppImage --appimage-extract
./squashfs-root/AppRun
```

**Windows** — Extract the entire portable ZIP. Keep `WebView2Loader.dll` next to `powerlens.exe` and launch the executable. This build expects the [Microsoft WebView2 Runtime](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution). The ZIP is unsigned and intended for local testing.

**macOS** — Build from source on a Mac using the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/), then run `npm ci` and `npx tauri build --ci`. The [application bundle](https://v2.tauri.app/distribute/macos-application-bundle/) appears under `src-tauri/target/release/bundle/macos/`. Use a current system WebView. No macOS binary is included here.

### Record without a window

Use `./powerlens --record` in a terminal for long observations. The recorder stays in the foreground, saves one history sample every ten seconds and needs no display server. It skips the WebView, process list, process disk counters and GPU handle checks. Leave the terminal open. Press Ctrl+C to stop, or launch the desktop app to review the same user's History. The recorder yields to a running desktop on its next tick. Nothing is installed as a service.

### Monitoring overhead

Overview keeps its default ten-second period. Live monitoring, Applications and Sensor Doctor request detailed process inspection. Give disk counters two detailed samples to establish a delta. A hidden window requests 60-second recording without process scanning when the WebView reports that it is hidden. For the smallest memory footprint, use the recorder.

The Linux collector never opens a GPU device node or calls a vendor management utility. It skips connector reads on GPUs whose runtime state is suspended or unknown. The desktop requests software rendering locally. An active GPU alone cannot identify its client. See [the 0.2.0 Hyprland benchmark and NVIDIA checks](docs/benchmark-0.2.0.md) for per-run observations and uncertainty.

### Build from checkout
Use current stable Rust (at least 1.89), Node 24 or later, npm and the [native build tools](https://v2.tauri.app/start/prerequisites/) for the target OS. On Linux include pkg-config, DBus, SQLite, GTK 3 and WebKitGTK 4.1 development files. On Arch check base-devel, rust, nodejs, npm, webkit2gtk-4.1, gtk3, dbus and sqlite. See the Ubuntu dependency list in the CI workflow. Initial dependency resolution and bundling require internet access. Runtime needs no network.

```sh
npm ci
npm run build
cargo build --release --locked --manifest-path src-tauri/Cargo.toml
./src-tauri/target/release/powerlens
```

On Windows run `src-tauri\target\release\powerlens.exe` after the build. Use `npx tauri build --ci` on the target platform for native [Windows packaging](https://v2.tauri.app/distribute/windows-installer/) or macOS bundles.

For local Arch packaging run `cd packaging && makepkg` from the checkout. To package the already built binary, use `npx tauri bundle --config packaging/linux.json --bundles pacman` and run `makepkg` inside `src-tauri/target/release/bundle/pacman`. This yields a local `powerlens-bin` archive. Inspect the generated PKGBUILD first. Standard makepkg metadata includes build paths and the host package list. Use a clean build environment for distribution.

To create Debian and AppImage bundles with the license files run `npx tauri build --config packaging/linux.json --bundles deb appimage`. Rebuild on the target distribution or an older compatible base. The Arch-built deb has no Debian compatibility guarantee.

## Investigate a drain
1. Open Overview. Charging watts describe flow into the pack. A wall meter is needed to measure total AC draw here.
2. In Sensor Doctor expand a row to see source, status, confidence and timestamp. Check CPU & GPU for residency, Applications for CPU, disk deltas and open graphics handles, and Live monitoring for USB, network and display state.
3. Unplug, keep a consistent workload and brightness, then record a baseline in Experiments. Close one optional client manually and record again. Keep the view open and use a 5–30 s interval. Review warnings before comparing. Save Markdown, JSON or CSV to the app data directory.
4. For overnight observations leave PowerLens running across suspend. Check Sleep analysis after the next scan. History shows CPU and discharge over time. Expand samples for battery and graphics state.

![Sensor Doctor on EndeavourOS](docs/sensors.png)

![Sleep analysis before the first recorded suspend](docs/sleep.png)

## How it fits
[PowerTOP](https://github.com/fenrus75/powertop) investigates wakeups and power behavior. [TLP](https://linrunner.de/tlp/) and [auto-cpufreq](https://github.com/AdnanHodzic/auto-cpufreq) manage power policy. [UPower](https://upower.freedesktop.org/) exposes power devices over D-Bus. [Mission Center](https://missioncenter.io/) monitors system resources and [nvtop](https://github.com/Syllo/nvtop) focuses on GPU workloads. PowerLens combines source-level troubleshooting, explicit uncertainty and repeatable manual comparisons in one read-only workflow.

## Privacy and architecture
On Linux Rust reads sysfs, procfs and the running UPower service. Windows and macOS use native counters and battery providers. Tauri delivers snapshots to a bundled React and Tailwind interface. SQLite stores selected time series under `$XDG_DATA_HOME/org.powerlens.desktop` (normally ~/.local/share/org.powerlens.desktop). Other platforms use the local application data directory under `org.powerlens.desktop`. App names and PIDs appear live only. No telemetry, accounts, automatic tuning or shell execution. Reports and databases are unencrypted. Up to 40 run summaries and preferences live in local WebView storage. Deleting summaries leaves exported files intact.

## Verification and contributions
Run `npm test` and `python3 -m unittest discover -s tools`, then in src-tauri run `cargo test --locked`, `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings`. The optional capture feature opens the actual desktop app, saves its visible WebView after 14 seconds to overview.png in the working directory and exits. Review for private information before sharing.

For Chromium checks after building, see the [offline browser suite](CONTRIBUTING.md#offline-browser-suite).

See [hardware, troubleshooting and roadmap](PROJECT_STATUS.md), [architecture](ARCHITECTURE.md), [interface design](DESIGN.md), [benchmark](BENCHMARK.md), [interview guide](LEARNING_GUIDE.md) and [contributor guide](CONTRIBUTING.md).

The interface includes [Lucide icons](docs/LUCIDE-LICENSE.txt) and a local copy of [Instrument Sans](fonts/OFL.txt). Neither requires a network connection.
