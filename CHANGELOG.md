# Changes

## 0.2.0 · local desktop preview

- Add a charcoal dashboard, warm yellow controls, white activity charts and an Issues inspector with evidence and verification steps. Keep keyboard chart inspection, compact navigation and light, dark and system themes.
- Avoid GTK scrollbar animation and loading unused EGL vendors in the software-rendered Linux window. Add a disposable Wayland frame counter and [benchmarks](docs/benchmark-0.2.0.md).
- Keep battery flow estimates available between minute marks when charge measurements change. Reset the energy window across gaps and changes of data source. Show runtime in hours and minutes.
- Separate Linux, Windows and macOS monitoring providers. Package local Linux and Windows builds and add a native CI matrix. Windows execution and macOS linking and execution still need their respective OSes.

## 0.1.3 · local memory and interface preview

- Use ordinary memory pages for the application process tree on Linux and turn off WebKit media support. Supply an interpreter-only JavaScript default for the local dashboard.
- Request timer-based display refresh in WebKit. This avoids probing primary DRM nodes for the refresh signal on the tested setup.
- Load History and Experiments on demand. Send a bounded CPU and GPU series on Overview and fetch only new rows on the latest History page.
- Link GPU intervals to filtered sensor readings. Add pointer and keyboard chart inspection, group filtering and a current-conditions checklist for paired experiments.
- Avoid enumerating sleeping GPU connectors in standard views. In detailed views use DRM node names to match existing process handles. Drop the delta baseline when a counter disappears.
- Add a browser interaction suite and an optional desktop syscall trace. See [measurements and caveats](docs/benchmark-0.1.3.md).

## 0.1.2 · local interface preview
- Show battery health and flow, a ten-minute CPU plot, graphics runtime states and grouped temperature findings in Overview.
- Open filtered Sensor Doctor results directly from missing readings. Search by display name, original metric, value or source.
- Support compact navigation in tiled windows, keyboard focus, interval selection and light, dark and system themes.
- Keep Sleep analysis results scoped to the current screen when switching views.

## 0.1.1 · local performance preview
- Subscribe to per-view updates. Restrict process I/O and descriptor enumeration to detail views.
- Skip connector reads unless the associated GPU reports active. Use the requested backlight setting for experimental controls.
- Avoid a large SQLite offset scan on every sample. Fetch smaller history pages and render details on expansion.
- Reduce WebKit caches and request software rendering. Add an optional foreground recorder without a WebView.
- Include a process-tree benchmark with control periods and runtime power accounting.

## 0.1.0 · unpublished preview
Initial Linux sensor collector, native desktop views, evidence rules, sleep and paired-run analysis, bounded local history and report export.
