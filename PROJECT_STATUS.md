# PowerLens project status · local preview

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
