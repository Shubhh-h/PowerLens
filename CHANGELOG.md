# Changes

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
