# PowerLens project status · local preview

## 0.2.0 · local desktop release candidate

Implemented the charcoal interface and an Issues workspace with separate Errors and Review filters, underlying sensor evidence and verification steps. The battery fallback now uses a moving energy window. The Linux software renderer avoids repeated GTK fade repaints and unnecessary EGL driver discovery. No global environment or power policy changes are needed. Read the [new benchmark](docs/benchmark-0.2.0.md) for the matched measurements and their limits.

### Verification and open work

- Linux x86-64 on EndeavourOS and Hyprland is the runtime-tested target. The suite passed 22 TypeScript, 15 Rust and 7 Python tests, lint and formatting checks, plus 66 browser layouts and navigation, chart, failure, recovery, report and history workflows. The screenshots in the current README use a recorded Linux sample with no process list. They are separate from the synthetic test fixtures.
- The extracted Arch package, Debian package and AppImage each opened on a private software-rendered X11 display and wrote three history rows. License resources matched the repository in all packages. These are smoke tests on the Linux development host. No package was installed.
- A Windows x64 portable build includes the WebView2 loader. The GNU LLVM target linked and the MSVC target passed a cross-check of all targets. The macOS Apple silicon and Intel targets passed release-mode compile checks including test code. A native Windows launch, macOS linking, native tests, signing and notarization remain unverified. The workflow prepares native bundles on manual dispatch. No signed packages are included in this repository.
- Windows and macOS report limited sensor coverage. Neither platform queries a GPU vendor for runtime power. Verify CPU, battery, app I/O, sleep and recorder takeover on actual hardware before broader distribution. See the [platform matrix](README.md#platform-support).
- The controlled GPU checks found no wake or NVIDIA device access. In a later live session, the GPU became active between samples and went back to sleep. The source of 64.121 seconds of activity remains unresolved. See the [live observation](docs/benchmark-0.2.0.md#later-gpu-activity-in-the-open-app).
- Next validate multiple hours of battery discharge and resume on physical machines, repeat GPU observations with external monitors, and test packages on clean distribution images. A low idle sample does not establish battery-life gains.

### Local troubleshooting

Use **Issues → Errors** for sensor faults and database writes. Open **Review** for degraded readings or thresholds and **Sensor Doctor → Missing** to see unsupported and restricted sources. For a blank Linux window after an upgrade, launch only this process with `POWERLENS_KEEP_EGL=1 ./powerlens` to restore normal EGL discovery. For a scrollbar comparison try `GTK_OVERLAY_SCROLLING=1 ./powerlens`. These diagnostics only affect the launched process. A user-supplied EGL or GTK override takes precedence. Never enable a GPU or change runtime power settings to diagnose an unavailable passive reading.

## Previous previews

The sections below record the scope and evidence of each earlier build.

## 0.1.3 · memory, graphics and interface

PowerLens now uses regular pages for its own process tree where supported, defaults to interpreted JavaScript and skips unused WebKit media features. The dashboard receives compact, bounded plot columns and borrows sensor rows during serialization. It keeps its ten-second default. Device intervals, keyboard and pointer chart inspection, scoped sensor filters, live experiment conditions and incremental history are implemented.

The [matched comparison and GPU evidence](docs/benchmark-0.1.3.md) cover six final launches, nine earlier comparisons and separate diagnostic checks on AC. Median PSS dropped by 25.96 MiB against 0.1.2 in the final series. The CPU difference is within a few ticks. Some windows overlapped NVIDIA activity, including one transition during 0.1.3. Continue checking on other drivers and external displays. Hardware power settings remain untouched.

## 0.1.2 · interface

The compact Overview shows charge, battery health, CPU history, graphics runtime states and expandable findings. Temperature alerts share a single row. Missing readings open a filtered Sensor Doctor view. The chart reads one page of stored samples on mount and appends samples from the existing subscription.

Layout checks covered ten views across five widths in a browser harness. The native Linux build was also exercised on a private display. See [the interface checks](CONTRIBUTING.md) and [the short idle comparison](docs/ui-check.md).

## 0.1.1 · performance and verification

Completed work includes profile-specific sampling, bounded view subscriptions, reduced WebKit overhead, smaller history pages, indexed expiry and a foreground recorder. The release was benchmarked against the original executable on the same machine. Read [the benchmark](BENCHMARK.md) for observations and caveats. Source-level regression checks cover PID parsing, sleeping and unsupported graphics devices, sampling cadence, background data scope, SQLite cap enforcement, duplicate recorder exclusion and the desktop lock.

Read-only checks passed for a repeated NVIDIA suspend window. An earlier desktop run overlapped activity near its end. The cause remains unresolved. No system changes or privileged actions were made. Do not claim universal wake-free behavior or a measured battery life improvement.

## 0.1.0 · initial implementation
1. EndeavourOS Hyprland inspection complete. BAT1 lacks instantaneous flow during charging. NVIDIA initially suspended. No reusable prototype located.
2. Added normalized readings and inventory. Permission mapping tested with synthetic errors.
3. Battery, per-core and PCI sampling passed local and fixture tests. No GPU telemetry queries.
4. Native snapshot IPC, navigation, theme and adaptive polling compile. History and comparison views pending.
5. Evidence rules and Sensor Doctor. Thresholds are screening prompts only. Stale snapshot warning after 125 seconds.
6. SQLite history, local WebView experiment summaries and fixed-path reports. Live comparison requires keeping the view open.
7. Clock-based sleep detection, energy loss, IRQ hint, hwmon, powercap and peripherals. Overnight fixture passed. No real suspend attempted.
8. Six Rust and five frontend tests passed. Native WebView smoke test, UPower D-Bus, disk deltas, chart and active display rule verified or exercised. See benchmark notes for scope.

9. Added contributor docs, real WebView screenshots, benchmark, CI, packaging and interview guide. Preview only.

## Hardware matrix and troubleshooting
| Path | Evidence | Limits |
|---|---|---|
| EndeavourOS, Hyprland, Intel CPU, Intel and NVIDIA graphics | Real desktop, AC charging, PCI PM, battery and temperature | No physical discharge cycle or suspend performed |
| NVIDIA runtime suspension | Live counters and synthetic PCI fixture | A desktop session overlapped a wake. No definitive attribution |
| Two packs, missing packs, missing GPU, energy fallback | Automated fixtures | No physical hotplug tests |
| AMD, integrated-only laptops, MUX changes, Ubuntu, Fedora, Debian | Generic provider paths where applicable | Untested hardware and distribution builds |
| Sleep drain | Eight-hour synthetic interval | No confirmed wake attribution |

If flow disappears, inspect power_now, voltage_now and current_now in Sensor Doctor. Allow at least a minute for an energy change. Health and discharge rate answer different questions. Runtime needs three valid samples in a discharge period. Missing powercap access is normal on restricted kernels. Keep the app unprivileged. Missing GPU entries may reflect firmware configuration. An enabled connector or USB power control set to on cannot establish waste. For an empty sleep page check older samples and ensure the app stayed open. A stale snapshot indicates that the worker is overdue. Restart if it persists.

## Open work
1. Add logind event boundaries, journal correlation, explicit unexpected-wake annotations and per-session reports. Today adjacent readings include awake time and a possible IRQ can be unrelated.
2. Expand safe vendor support for GPU load, watts and temperature. Avoid guessing physical MUX position. No GPU management utility is called. No per-process network or precise wake frequency, USB watts or exact application watts. Descriptor scans stop at 1,024 entries per PID. Service detection only sees selected running processes.
3. Add persistent diagnostic events, sustained workload rules, time weighting, experiment migration from WebView storage to SQLite, storage batching and selectable history ranges. Current history stores selected sensor data. The energy fallback appears at measurement boundaries. One backlight is tracked. A CPU match cannot prove equivalent workloads.
4. Exercise full interactive experiments, exports and multi-hour idle on more machines. Confirm packaging in a clean Arch chroot and target distributions. Review dependency licenses and set private security contacts before public distribution.

## 0.1.0 release checks
The native executable and extracted AppImage each persisted two samples in a 14-second startup check before the test timeout ended them. The capture build exited normally after producing screenshots. Direct AppImage mounting was denied by FUSE in this session. The deb was built but never installed. The local PKGBUILD passed shell syntax checking only. CI has not run on GitHub. No packages were published.

## 0.1.1 verification
Eleven Rust tests, five frontend tests and four benchmark-harness tests passed locally. Rustfmt, Clippy with warnings denied, TypeScript compilation, Vite production build and shell syntax checks passed. The native release displayed real data on Hyprland and a private X11 screen. Recorder startup and desktop handoff locks were tested in disposable profiles. The benchmark used the original 0.1.0 hash and the new 0.1.1 native hash recorded in docs/measurements.json.

The measurements cover short sessions with AC connected. The recorder has no process diagnostics. Field validation is still needed for battery-only runtime, external displays on sleeping GPUs, physical suspend/resume, long-term idle load, app navigation and releases on other distributions.

The 0.1.1 Debian archive and AppImage were extracted locally. Both launched their 30-scan collector checks. The Tauri AppImage step stalled before compression, so the prepared 0.1.1 AppDir was bundled using appimagetool with the local 0.1.0 AppImage's launcher runtime and single-worker zstd compression. The application and assets inside are 0.1.1. No packages were installed, signed or published. Debian compatibility and direct FUSE launch remain unverified.

## 0.1.3 verification

- Thirteen Rust tests, seventeen frontend tests and five benchmark-harness tests passed locally. Rustfmt, Clippy with warnings denied, TypeScript, Prettier, shell syntax and Vite production checks passed. A second frontend build produced identical asset hashes.
- Chromium passed sixty page and width combinations. Browser-only fixtures covered keyboard navigation, chart probes, filters, dropped subscriptions and retry, retention, history paging, paired discharge experiments and report requests in three formats. These tests used a disposable profile. A real discharge experiment and native end-to-end report export remain unverified.
- Native WebKitGTK displayed real readings in Overview, Sensor Doctor, History, CPU & GPU, Settings, Sleep analysis and Experiments on a private display. The release also opened on the user's Hyprland desktop. Real screenshots in the README are from the private display. No user desktop images were collected.
- The final 77-second isolated desktop trace had zero NVIDIA or DRM device opens or ioctls. An earlier candidate opened an NVIDIA node for two display resource queries. Switching the WebKit refresh source to a timer removed those calls in the measured isolated session. The [NVIDIA report](docs/benchmark-0.1.3.md#nvidia-evidence) includes controls and the limits of this evidence.
- The local Arch package, Debian archive and extracted AppImage each displayed a running process tree and saved three real samples over twenty seconds in independent temporary profiles. They include font and icon licenses. The Arch package omits the host package inventory and local directory paths normally included in .BUILDINFO. Its .MTREE was regenerated and pacman read the package metadata. No packages were installed, signed, uploaded or published. Clean-distribution testing and a direct FUSE launch are still open.

The existing Hyprland profile sampled every five seconds. Live CPU was variable and higher than in the controlled ten-second X11 comparison. Investigate rendering activity with a reproducible Wayland workload. The GPU remained active through a four-minute preflight, so the final live session could not establish a wake-free result. Review the per-window records instead of interpreting an active GPU as evidence against a particular client.
