# PowerLens
An offline Linux desktop utility for investigating short battery life, heat and graphics devices that stay awake. Start with a finding, inspect the kernel evidence and test one change at a time. This is an unpublished MIT preview.

![PowerLens showing battery health, CPU load and GPU runtime state](docs/overview.png)

Choose a diagnostic to see its evidence and how to verify it. The CPU plot and graphics strips share a time window that grows from one to ten minutes. Point at the CPU or History chart, or focus it with Tab and step through readings with the arrow keys. Home and End move to the first and last reading. Gaps indicate missing readings or interruptions.

Expand a GPU row for its driver and a count of intervals with active time. Use **View readings** to inspect that device. The missing readings link opens Sensor Doctor. Press `/` to search, filter by group, or use Escape to clear your query.

## Run
On a compatible x86-64 EndeavourOS desktop, run the supplied powerlens executable as your normal user. The native build dynamically links system libraries including WebKitGTK 4.1 and SQLite. For an AppImage on systems without FUSE use an empty directory and run the following.

```sh
./PowerLens_0.1.3_amd64.AppImage --appimage-extract
./squashfs-root/AppRun
```

### Record without a window

Use `./powerlens --record` in a terminal for long observations. The recorder stays in the foreground, saves one history sample every ten seconds and needs no display server. It skips the WebView, process list, process disk counters and GPU handle checks. Leave the terminal open. Press Ctrl+C to stop, or launch the desktop app to review the same user's History. The recorder yields to a running desktop on its next tick. Nothing is installed as a service.

### Monitoring overhead

Overview keeps its default ten-second period. Live monitoring, Applications and Sensor Doctor request detailed process inspection. Give disk counters two detailed samples to establish a delta. A hidden window requests 60-second recording without process scanning when the WebView reports that it is hidden. For the smallest memory footprint, use the recorder.

The collector never opens a GPU device node or calls a vendor management utility. It skips connector reads on GPUs whose runtime state is suspended or unknown. The desktop requests software rendering locally. An active GPU alone cannot identify its client. See [the 0.1.3 benchmark and NVIDIA checks](docs/benchmark-0.1.3.md) for per-run observations and uncertainty.

### Build from checkout
Use current stable Rust (at least 1.89), Node 24 or later, npm, a C toolchain, pkg-config, DBus, SQLite, GTK 3 and WebKitGTK 4.1 development files. On Arch check base-devel, rust, nodejs, npm, webkit2gtk-4.1, gtk3, dbus and sqlite. See the Ubuntu dependency list in the CI workflow. Initial dependency resolution and bundling require internet access. Runtime needs no network.

```sh
npm ci
npm run build
cargo build --release --locked --manifest-path src-tauri/Cargo.toml
./src-tauri/target/release/powerlens
```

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
Rust reads sysfs, procfs and the running UPower service. Tauri delivers snapshots to a bundled React and Tailwind interface. SQLite stores selected time series under `$XDG_DATA_HOME/org.powerlens.desktop` (normally ~/.local/share/org.powerlens.desktop). App names and PIDs appear live only. No telemetry, accounts, automatic tuning or shell execution. Reports and databases are unencrypted. Up to 40 run summaries and preferences live in local WebView storage. Deleting summaries leaves exported files intact.

## Verification and contributions
Run `npm test` and `python3 -m unittest discover -s tools`, then in src-tauri run `cargo test --locked`, `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings`. The optional capture feature opens the actual desktop app, saves its visible WebView after 14 seconds to overview.png in the working directory and exits. Review for private information before sharing.

For Chromium checks after building, see the [offline browser suite](CONTRIBUTING.md#offline-browser-suite).

See [hardware, troubleshooting and roadmap](PROJECT_STATUS.md), [design](ARCHITECTURE.md), [benchmark](BENCHMARK.md), [interview guide](LEARNING_GUIDE.md) and [contributor guide](CONTRIBUTING.md).

The interface includes [Lucide icons](docs/LUCIDE-LICENSE.txt) and a local copy of [Public Sans](fonts/OFL.txt). Neither requires a network connection.
