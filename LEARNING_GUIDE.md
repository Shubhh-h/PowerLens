# Defending PowerLens in an interview

## Follow one reading
Start with sensor.rs. Linux exposes many device attributes through virtual files. A successful open does not guarantee a successful read. On the test laptop power_now existed but returned ENODEV. raw distinguishes missing and permission errors. number converts units and rejects malformed or impossible values. Inspect the Option in Metric. Absence must survive serialization as null. The display uses a status instead of formatting null as zero.

Try the packs integration test. Two simulated packs each expose 12,000,000 microvolts and 1,000,000 microamps. Divide each by a million before multiplying to obtain 12 watts. Thirty watt-hours divided by 12 watts suggests 2.5 hours at that load. Each estimate describes one pack. Sequential discharge policies make summing these estimates unsafe.

## Power is a rate
Energy measures work. Power is how quickly energy changes. A drop of 0.2 Wh in 60 seconds gives 0.2 × 3600 / 60 = 12 W. Small changes can disappear in gauge rounding. Waiting at least a minute reduces quantization noise. A rolling mean of up to twelve valid rates smooths bursts but lags workload changes. The current implementation weights observations equally. Derive a time-weighted estimator for irregular sampling as an exercise.

Battery health uses full-charge capacity divided by design capacity. Both must be in the same unit. This measures estimated storage capacity. It cannot explain which process discharged a battery.

## Counters need two snapshots
In compute.rs, sum the first eight fields of each /proc/stat CPU row. Guest time is already charged to user counters. Subtract idle and iowait to define busy time. Divide the change in busy ticks by the change in total ticks. A full logical core on eight equal cores accounts for roughly 12.5% of machine capacity. Pair PIDs with process start ticks to avoid subtracting counters belonging to different processes. Counter resets invalidate an interval.

PCI runtime active and suspended times work similarly. An enabled display can require an active device even when utilization is tiny. Reading a symlink in procfs can identify a client without opening a graphics device. An open descriptor might be idle. Sampling can miss short transitions. Try adding a fixture where the state at both endpoints is suspended but active time increased.

## Sleep and uncertainty
Linux CLOCK_BOOTTIME includes suspend. CLOCK_MONOTONIC excludes it. The change in their difference approximates suspended seconds without relying on the wall clock. The nearest battery samples also include awake time. A four Wh decrease over eight hours gives about 0.5 W. A wake IRQ is a lead, and the tool cannot infer whether waking was intentional.

## Rust ownership and scheduling
Monitor owns previous observations. Only its worker mutates them. A bounded queue carries view and period changes to the worker. The worker publishes just the rows for the selected view over a Tauri channel. It sleeps until either a subscription arrives or the next sample is due. SQLite WAL lets a second connection read history during writes. Consider how a slow D-Bus response or thousands of open descriptors affects latency. Explain why a bounded history cannot guarantee 30 days at five-second resolution.

## Practise explaining these decisions
1. Why prefer a missing value to zero? Zero contributes to an average and can imply infinite runtime.
2. What could falsify an application diagnosis? Repeat an idle baseline, close just that client and repeat. Reverse the order to check for thermal drift.
3. Why resist adding privileged monitoring? Wider visibility brings a larger attack surface and may alter the device under test.
4. How would you test a new provider? Introduce a fixture root, record expected units and failure cases, then measure runtime counters with and without the collector on real hardware.
5. Where could the design improve? Replace polling with logind sleep signals, separate process scans from the faster battery loop and retain time-weighted evidence windows for rules.

## How would you prove a monitor is inexpensive?
Measure the observer. A 30-scan loop isolates the collector and exaggerates how often it runs. An idle window also pays for GTK, the renderer, IPC and SQLite. Record both. Compare equal-length windows after the same warm-up and alternate the order. Track unrelated machine load, plug state, interval and sample count. Keep a trial where the GPU began active separate from a clean suspend trial.

For every stable process in the app tree, add the change in user ticks and system ticks. Divide the result by clock ticks per second and elapsed seconds, then multiply by 100 for percent of one logical CPU. PSS apportions shared memory across processes. Summing RSS instead would count shared pages multiple times. A short trial with no measurable ticks provides an upper bound at that resolution. It cannot establish zero CPU cost.

## How could a GPU wake be missed?
Imagine the GPU is suspended at both endpoints but spent 40 ms active in between. Checking only the strings misses that wake. Compare runtime_active_time and runtime_suspended_time as well. Require suspended time to advance by about the wall duration. Missing counters, resets and a GPU active before launch cannot support a wake-free result. Even a positive increment needs a control window, because other programs can use the GPU. Reading a descriptor link indicates a client. It does not establish that the client submitted work.

## Why keep different sampling paths?
Enumerating every process's descriptors costs roughly the total number of visible descriptors. Overview can detect a busy process using two reads of its stat file without visiting those descriptors. Applications opts into the additional data. The CLI recorder omits both paths. Skipping unavailable counters must also invalidate the previous baseline, or the first displayed I/O delta could span hours.

## Why did a change outside React save so much RAM?

A process can reserve a large virtual address range and touch only a few parts of it. Linux backs those touched addresses with physical pages. A transparent huge page can reduce address-translation work for dense data, but a sparse allocation may use only a small fraction of each large page. A WebView has several processes with their own allocations. Look at `Pss` and `AnonHugePages` in each process's `/proc/PID/smaps_rollup` before guessing which UI component consumes memory.

PowerLens requests ordinary pages for its own process tree and avoids retaining a JavaScript compiler for a dashboard that updates every few seconds. A workload with continuous computation could pay a CPU penalty for running without a JIT. A kernel that already uses ordinary pages may save very little. Keep the UI, cadence, power source and display constant, vary one option at a time, and measure both CPU and PSS. The [release measurements](docs/benchmark-0.1.3.md) describe the comparison.

## How do you reduce chart work without dropping samples?

Ten minutes at five-second spacing gives 120 intervals and 121 endpoints. Query only those timestamps and transfer the few series needed by the screen. When the database responds after a live update, keep the live point at that timestamp. A GPU active share belongs to the interval ending at a reading. A missing interval must stay blank. Drawing a zero there would claim the device slept. Test the difference by temporarily omitting an observation in a fixture.

## 0.2.0 · What would you investigate if a ten-second timer used too much CPU?

A slow sampling interval limits collector work. It says little about drawing. A scrollbar can fade through many frames after an input event. In a software-rendered window that can mean repainting and copying a large surface over and over. Measure the parent and renderer separately, count Wayland damage requests in a diagnostic run, and compare the same workload with ordinary scrollbars. Keep the traced run separate because logging changes the workload. This is why the [benchmark](docs/benchmark-0.2.0.md) separates launch from idle.

A mapped library also has a cost even when no GPU context is active. Proportional set size divides shared pages between users of those pages. Sum the process tree's PSS to estimate memory attributable to the app. One cannot infer a GPU wake from a library name. Check kernel runtime state, active and suspended time deltas, and device access by the app and its children.

**Why does an estimated discharge reading stay visible after a minute?** With energy in watt-hours and elapsed time in seconds, average watts equal the energy decrease multiplied by 3600 and divided by elapsed seconds. At every scan keep the newest earlier reading that is at least 60 seconds old. Using a moving window permits another estimate on the next scan. Missing energy, reversals of time, long pauses or a change of source invalidate the energy comparison. An unchanged coarse counter cannot establish zero consumption.

**Why can the same app have different readings across platforms?** The provider controls how to read a value. The shared measurement model describes what it means. CPU and battery can fit that model on multiple systems. Passive GPU residency needs a reliable provider, and an unsupported reading must stay distinct from a measured zero. Cross-compiling checks types and, for Windows here, linking. Only a native run can verify driver responses, permissions and the window.
