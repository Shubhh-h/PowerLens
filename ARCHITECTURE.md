# Architecture and roadmap

## 0.2.0 platform boundary

The library exports one `Monitor` and three acquisition profiles. The compiler selects [the Linux implementation](src-tauri/src/linux.rs) or [the Windows and macOS implementation](src-tauri/src/desktop.rs). All providers return the same typed rows with source, units, time, status and error. The history writer, chart series, diagnostic rules, report formats and Tauri commands are shared. No GPU vendor management library is needed for collection.

Linux uses sysfs, procfs and UPower. Device discovery, [runtime accounting](https://docs.kernel.org/power/runtime_pm.html) and app handle inspection are separate. Connector checks skip sleeping devices. A process with a graphics handle is evidence of access only. On Windows and macOS, sysinfo supplies CPU deltas and inventory, and starship-battery reads OS battery information. Only detailed profiles enumerate processes on those platforms. The process baseline is discarded on leaving the detailed profile. Windows can fall back to the aggregate battery indicator. macOS infers AC presence from pack state. Unsupported counters remain unknown.

The sleep estimate compares two clocks. The Linux implementation uses boottime and monotonic time. Windows subtracts [awake time](https://learn.microsoft.com/en-us/windows/win32/api/realtimeapiset/nf-realtimeapiset-queryunbiasedinterrupttime) from elapsed ticks. The macOS implementation uses [raw monotonic and uptime clocks](https://raw.githubusercontent.com/apple-oss-distributions/Libc/main/gen/clock_gettime.3). A gap over one second invalidates delta baselines. Sleep notes are inferred observations, with no wake source attribution.

### From reading to action

`sampler.rs` supplies each view with the readings it requires. A shared set of signals keeps the Issues count current even when another screen is open. `issues.ts` combines threshold rules and operational failures. It separates errors from review items and preserves links to the underlying readings. `IssuesPanel.tsx` shows the evidence, a check and a verification step. On a narrow window the inspector stacks below its list. The [design reference](DESIGN.md) describes the color and interaction system.

### Keeping a visible window quiet

The desktop uses the existing backend channel and keeps charts still between samples. GTK overlay scrollbar animation caused repeated surface damage in a software-painted Wayland window. The process now requests a regular scrollbar via [GTK's environment controls](https://docs.gtk.org/gtk3/running.html). With software rendering PowerLens can also skip [EGL vendor discovery](https://github.com/NVIDIA/libglvnd/blob/master/src/EGL/icd_enumeration.md). Explicit environment overrides take precedence. These defaults exist only for the launched process and its children. See [the comparison](docs/benchmark-0.2.0.md).

## Linux implementation history

A single unprivileged Rust worker reads Linux pseudo-files, normalizes observations with provenance and writes bounded SQLite history. The React client evaluates diagnostic rules on the overview data delivered over a typed Tauri channel. No remote origins or shell plugin. Separate static inventory from timed deltas. Keep battery flows separate. Read PCI runtime accounting without opening graphics nodes. Never infer GPU work from a file descriptor.

Build in order: inventory and validation, sampled battery and compute counters, native views, evidence rules, storage and paired observations, suspend and peripheral evidence, fixture and local checks, distribution. Later add logind events and calibrated workload controls.

References: https://docs.kernel.org/power/power_supply_class.html (micro units), https://docs.kernel.org/power/runtime_pm.html (runtime PM versus system sleep), https://v2.tauri.app/security/capabilities/ (restrict window grants).

## Implementation boundaries
- sensor.rs handles file reads, scale validation, status and timestamps. The inventory, battery, compute and platform modules contribute independent rows. Monitor resets counter history when the suspend clocks diverge. One worker owns the mutable state. No separate daemon is installed.
- The Tauri commands `watch`, `recent`, `history` and `export_report` provide a view-specific stream, a compact plot, 120-row pages and exclusive report creation. Retention defaults to seven days with a hard 60,000 record limit. Settings are applied on the next write. SQLite WAL handles reader concurrency. One compact JSON row per scan trades historical detail for simpler schema evolution. Full live provenance is not retained.
- rules.ts uses review thresholds of 80% full/design capacity, 75% active residency on multi-GPU machines without an observed enabled output on that device, 10% machine CPU per process and 90°C. These are inspection prompts, not hardware safety limits. Multiple hot sensors share one finding.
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

## Memory and chart data in 0.1.3

Before GTK starts, Linux receives a best-effort [PR_SET_THP_DISABLE](https://man7.org/linux/man-pages/man2/PR_SET_THP_DISABLE.2const.html) for the PowerLens process. Child processes inherit this policy. It avoids allocating large transparent huge pages for sparse mappings on the test machine. It does not write to sysfs or change the host policy. Set `POWERLENS_KEEP_THP=1` on a single launch to keep the inherited policy.

WebKit runs this small, infrequently updated interface with media disabled and a default of `JSC_useJIT=false`. JavaScript still executes. An explicitly supplied value takes precedence. These [WebKit environment options](https://trac.webkit.org/wiki/EnvironmentVariables) are implementation dependent. For a comparison on another Linux host, launch once normally and once with `POWERLENS_KEEP_THP=1 JSC_useJIT=true ./powerlens`. That changes both variables for that process only. Isolate each variable in separate runs to estimate its contribution.

The process also requests `WEBKIT_FORCE_VBLANK_TIMER=1` by default. WebKit's [refresh source selection](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/glib/DisplayVBlankMonitor.cpp) checks this flag before creating a DRM display monitor. On the test laptop this removed brief startup queries to the NVIDIA primary display node. WebKit and GTK can still load graphics libraries or use the compositor's integrated GPU. This is independent of the Rust sampling interval. Existing environment values take precedence.

The worker borrows matching rows during serialization and sends an owned IPC response. Only enabled connectors are relevant to the Overview rule. CPU & GPU retains the full collected connector list. A fresh run, absent counters and counter resets all require a new baseline before reporting a GPU interval. Standard sampling skips DRM directory enumeration for an inactive or unknown device. Detailed sampling can list node names and read existing descriptor links. The state is checked again immediately before reading each active connector. A check and the following read cannot be made atomic.

On Overview entry or return to visibility, `recent` projects the last 600 seconds of stored data into aligned arrays of time, CPU and GPU shares. At five-second spacing this covers at most 121 timestamps including both endpoints. Continuous updates come from the existing channel. Live data wins on duplicate timestamps. Unknown values stay absent. The UI leaves gaps over 65 seconds and uses the same horizontal bounds for all devices. A zero GPU share is drawn along the baseline.

History, Sleep analysis, Experiments and retention controls share a deferred bundle. The latest History page uses a strict lower bound for updates. Older pages use a strict upper bound and remain fixed as new samples arrive. Each page requests one additional record to determine if older data exists. The UI keeps at most 120 rows and expands details on demand.
