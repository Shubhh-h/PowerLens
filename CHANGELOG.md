# Changes

## 0.1.1 · local performance preview
- Subscribe to per-view updates. Restrict process I/O and descriptor enumeration to detail views.
- Skip connector reads unless the associated GPU reports active. Use the requested backlight setting for experimental controls.
- Avoid a large SQLite offset scan on every sample. Fetch smaller history pages and render details on expansion.
- Reduce WebKit caches and request software rendering. Add an optional foreground recorder without a WebView.
- Include a process-tree benchmark with control periods and runtime power accounting.

## 0.1.0 · unpublished preview
Initial Linux sensor collector, native desktop views, evidence rules, sleep and paired-run analysis, bounded local history and report export.
