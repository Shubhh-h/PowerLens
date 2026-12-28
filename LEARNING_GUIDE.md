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
Monitor owns previous observations. Only its worker mutates them. The worker publishes a complete vector through a mutex after collecting data, keeping file I/O outside the critical section. The atomic interval is independent of the vector. SQLite WAL lets a second connection read history during writes. Consider how a slow D-Bus response or thousands of open descriptors affects latency. Explain why a bounded history cannot guarantee 30 days at five-second resolution.

## Practise explaining these decisions
1. Why prefer a missing value to zero? Zero contributes to an average and can imply infinite runtime.
2. What could falsify an application diagnosis? Repeat an idle baseline, close just that client and repeat. Reverse the order to check for thermal drift.
3. Why resist adding privileged monitoring? Wider visibility brings a larger attack surface and may alter the device under test.
4. How would you test a new provider? Introduce a fixture root, record expected units and failure cases, then measure runtime counters with and without the collector on real hardware.
5. Where could the design improve? Replace polling with logind sleep signals, separate process scans from the faster battery loop and retain time-weighted evidence windows for rules.
