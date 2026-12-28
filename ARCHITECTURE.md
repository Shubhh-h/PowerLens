# Architecture and roadmap
A single unprivileged Rust worker reads Linux pseudo-files, normalizes observations with provenance, evaluates rules and writes bounded SQLite history. A bundled React view requests snapshots over typed Tauri commands. No remote origins or shell plugin. Separate static inventory from timed deltas. Keep battery flows separate. Read PCI runtime accounting without opening graphics nodes. Never infer GPU work from a file descriptor.
 
Build in order: inventory and validation, sampled battery and compute counters, native views, evidence rules, storage and paired observations, suspend and peripheral evidence, fixture and local checks, distribution. Later add logind events and calibrated workload controls.
 
References: https://docs.kernel.org/power/power_supply_class.html (micro units), https://docs.kernel.org/power/runtime_pm.html (runtime PM versus system sleep), https://v2.tauri.app/security/capabilities/ (restrict window grants).
