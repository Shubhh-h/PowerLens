# Architecture and roadmap
A single unprivileged Rust worker reads Linux pseudo-files, normalizes observations with provenance and writes bounded SQLite history. The React client evaluates diagnostic rules on the overview data delivered over a typed Tauri channel. No remote origins or shell plugin. Separate static inventory from timed deltas. Keep battery flows separate. Read PCI runtime accounting without opening graphics nodes. Never infer GPU work from a file descriptor.

Build in order: inventory and validation, sampled battery and compute counters, native views, evidence rules, storage and paired observations, suspend and peripheral evidence, fixture and local checks, distribution. Later add logind events and calibrated workload controls.

References: https://docs.kernel.org/power/power_supply_class.html (micro units), https://docs.kernel.org/power/runtime_pm.html (runtime PM versus system sleep), https://v2.tauri.app/security/capabilities/ (restrict window grants).

## Implementation boundaries
- sensor.rs handles file reads, scale validation, status and timestamps. The inventory, battery, compute and platform modules contribute independent rows. Monitor resets counter history when the suspend clocks diverge. One worker owns the mutable state. No separate daemon is installed.
- The Tauri commands watch, history and export_report provide a view-specific stream, 120-row pages and exclusive report creation. Retention defaults to seven days with a hard 60,000 record limit. Settings are applied on the next write. SQLite WAL handles reader concurrency. One compact JSON row per scan trades historical detail for simpler schema evolution. Full live provenance is not retained.
- rules.ts uses review thresholds of 80% full/design capacity, 75% active residency on multi-GPU machines without an observed enabled output on that device, 10% machine CPU per process and 90°C. These are inspection prompts, not hardware safety limits. The first four findings are displayed in scan order.
- compare.ts compares runs of at least 300 seconds, within 30 seconds of each other, with gaps up to 35 seconds, identical available supply/device signatures, stable matching backlight and mean CPU within five percentage points. It compares sampled discharge means or energy differences using the same method for each run. A negative watt delta means less observed drain. A positive hour delta means more projected runtime at baseline energy.
- Chart.tsx uses small native SVG time plots to avoid a chart dependency for two series. A hidden document requests a 60-second interval. Visibility handling depends on the compositor and WebView. Hardware readings are polled on the worker. The WebView only subscribes when its view, visibility or interval changes. Logind integration and batched storage are future work.


## Sampling and rendering in 0.1.1

| Mode | Data collection | Delivery |
|---|---|---|
| Overview and standard views | CPU ticks and process CPU deltas, sensor and device readings | Rows needed by the current screen |
| Applications, Live and Sensor Doctor | Also read accessible process disk counters and descriptor symlinks | Detailed rows for the active screen |
| Hidden document | No process scan or static inventory | SQLite only, 60 seconds |
| Terminal recorder | No process scan, static inventory or WebView | SQLite only, 10 seconds |

The sampler thread owns previous counters, its reusable D-Bus connection, the last snapshot and the SQLite writer. It sleeps on a bounded channel until the next sample or a view change. Switching views replays available rows. Increased detail has a minimum five-second sample spacing. Leaving detailed mode clears disk baselines at the next scan. PID identity includes start ticks. A hidden document stops receiving UI messages, and the visible client expires old data after 125 seconds. In the absence of visibility signals the configured visible cadence remains in effect.

The frontend uses the [WebKitGTK document viewer cache](https://webkitgtk.org/reference/webkit2gtk/stable/enum.CacheModel.html) and requests [software rendering](https://webkitgtk.org/reference/webkit2gtk/stable/enum.HardwareAccelerationPolicy.html). Before starting GTK, the app supplies defaults for WEBKIT_DISABLE_DMABUF_RENDERER and WEBKIT_DISABLE_COMPOSITING_MODE only in its own environment. Existing values are preserved. Support can vary with WebKitGTK. No compositor or driver configuration is written.

The SQLite writer uses an immediate transaction for expiry, insertion and cap enforcement. It counts rows on the first transaction and again if another connection commits changes. Otherwise it updates the count from affected rows. This removes the deep OFFSET scan on each sample. Opening the settings page only reads retention, and the history UI builds item details when expanded.

The optional recorder initializes just the sensor and storage paths. Two advisory locks in the application data directory prevent duplicate recorders and let a desktop take over between writes. An active recorder never holds the desktop lock while sleeping. Advisory locks vanish on process exit. The empty lock files may remain. The older 0.1.0 release does not participate, so avoid recording into the same profile with both versions.
