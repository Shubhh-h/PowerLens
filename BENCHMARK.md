# PowerLens measurements

Start with the [0.2.0 Hyprland comparison](docs/benchmark-0.2.0.md) and [aggregate measurements](docs/measurements-0.2.0.json). It separates startup repaints, warm desktop cost, no-window collection and NVIDIA device tracing. Testing used the uninstalled executables. Earlier sessions below provide context for variability.

The [0.1.3 benchmark](docs/benchmark-0.1.3.md) compares the final release against 0.1.2 and preserves an earlier three-version series using the same protocol. It includes separate NVIDIA checks. Earlier measurements are preserved below and in the [0.1.2 interface check](docs/ui-check.md). Compare releases within each session because shared libraries affect PSS.

# Idle performance and NVIDIA observations · 0.1.1

All measurements here are from one EndeavourOS laptop, kernel 7.3.10-arch1-1, Intel i5-11300H, Hyprland and hybrid graphics. The laptop was on AC. No power policy, brightness, driver, service or firmware setting was changed. No benchmark used the normal user database. The results do not measure energy consumption, battery life or long-term reliability.

## Collector cost

Five batches per mode, 30 scans per batch. The order of the executables alternated between batches. Elapsed time excludes launching the binary. Process CPU time includes its startup. All values in the table are medians. The last batches overlapped the start of separate instrumentation, so individual times varied. See the [per-run JSON](docs/measurements.json) for every observation.

| Release and work | Wall ms per scan | CPU ms per 30 scans |
|---|---:|---:|
| 0.1.0, always checks process I/O and open handles | 17.21 | 522.64 |
| 0.1.1, Overview | 4.44 | 161.34 |
| 0.1.1, detailed process inspection | 16.68 | 502.43 |

At the same ten-second default cadence, Overview saves about 74% of elapsed collector time. Most savings come from doing less work when process I/O and GPU handles are not displayed. A detailed scan still costs about as much as before. Neither benchmark loop includes a GUI or SQLite writes.

## Native desktop and recorder

Two paired runs in reversed order on the existing Hyprland session. Each included a fresh profile, 13 seconds to warm up and a 40-second observation. Both versions persisted six real samples spanning about 50 seconds. The display remained available for normal user interaction. Results vary with window activity and other workloads. Do not interpret a comparison between different pairs as an improvement.

| Order | Old CPU | New CPU | Old PSS | New PSS | Machine CPU, old / new |
|---|---:|---:|---:|---:|---:|
| New then old | 5.300% | 5.000% | 270.43 MiB | 243.26 MiB | 20.25% / 15.60% |
| Old then new | 0.575% | 0.325% | 247.07 MiB | 216.73 MiB | 15.39% / 15.59% |

Desktop memory fell by 10–12% in those pairs. CPU varied substantially, including a separate 4.5% native GPU verification run, so these figures alone cannot establish a stable idle CPU reduction. The original exploratory baseline and an early software rendering probe are included in the JSON as initial and render-test. They use different durations and are excluded from paired results.

The optional **0.1.1 recorder** without a WebView measured **19.48 MiB PSS** and one tick of CPU over 60 seconds (about 0.017% of one logical core, near the resolution limit). It persisted eight samples spanning 70 seconds including warm-up. It omits all process profiling. It is a separate use case from the visible app.

## Isolated idle comparison

Four launches ran on a private X11 framebuffer with no input. The order was old, new, new, old. Both versions used software rendering and a fresh profile. Each run wrote five samples and was observed for 30 seconds after a 13-second warm-up. The display server was excluded from the process tree. The machine was still running other applications.

| Pair | Old CPU | New CPU | Old PSS | New PSS | Machine CPU, old / new |
|---|---:|---:|---:|---:|---:|
| 1 | 0.700% | 0.433% | 164.07 MiB | 164.35 MiB | 16.41% / 30.30% |
| 2 | 0.633% | 0.367% | 167.26 MiB | 166.08 MiB | 44.40% / 26.94% |

Mean CPU use across the two trials per version moved from 0.667% to 0.400% of a logical core. Mean of the per-run PSS medians was 165.7 versus 165.2 MiB. The primary memory benefit appears on the native desktop where the original used a different rendering path. The trials are too short and the workloads too variable to predict an exact saving on other machines. Package temperature reached 100°C during concurrent workloads, including outside release compilation. No cooling settings were altered.

## What was counted

The harness measures the PowerLens process and its surviving descendants. It identifies a process by PID and start ticks and rejects changing process trees at the seven sample points. Processor cost is the sum of user and system tick deltas divided by 100 ticks/second and elapsed seconds, expressed as a percentage of **one** logical core. Memory is the median of seven sums of proportional set size from smaps_rollup. PSS apportions shared pages and may change as unrelated applications start or exit. Transient processes and system-wide graphics or compositor costs can be missed.

## NVIDIA verification

Target PCI function 0000:01:00.0 used the nvidia driver. No vendor utility was invoked. The harness reads the Linux [runtime power management](https://docs.kernel.org/power/runtime_pm.html) status and accounting attributes at the endpoints, plus roughly half-second samples during longer windows. Each JSON triple is state, active milliseconds and suspended milliseconds. To label an interval clean, every sample must be suspended, active time must remain constant and suspended time must advance monotonically by approximately the window duration. The allowance is 2% or 25 ms, whichever is larger. Accounting is driver dependent. This cannot exclude sub-millisecond activity or activity outside the window.

- Before the first desktop run, the GPU woke with PowerLens closed. Runs that start active are inconclusive for wakeups.
- In the second native pair the GPU suspended while 0.1.0 was running. During 0.1.1 it stayed suspended for roughly 52 seconds, then accumulated 1,000 ms of active time by the end. It remained active during subsequent controls. No NVIDIA device descriptor was observed in the sampled PowerLens process tree. Neither that observation nor the control proves which program woke the device.
- All 15 collector batches (450 samples across both releases) had unchanged active time with advancing suspended time. In separate Linux syscall checks, 30 optimized Overview and 30 optimized detailed scans each opened the three runtime attributes 30 times. Neither trace showed device opens or ioctls on NVIDIA or DRM nodes or reads under /proc/driver/nvidia. Only the collectors were traced. This does not establish what a particular desktop graphics stack may do at initialization.
- In a repeat sequence with a three-second preflight, three 20-second controls bracketed two separate launches (desktop and recorder, 33 seconds each). Active time was **2,775,123 ms** throughout. Both launches passed 70 observations each and each persisted four samples. The 33-second desktop interval accumulated 33,035 ms of suspended time. The recorder accumulated 33,002 ms. The observations cover this driver, workload and interval only.
- An exploratory virtual display server opened the NVIDIA render node. The GPU was active before its first application launch. That trial was stopped and excluded. The isolated runs use a replacement display without GLX and with no detected device handle at preflight. The native suspended sequence above was performed separately before either virtual display was started.

This supports passive collection on the tested machine. It does not certify that every desktop launch is wake-free. Keep the mixed native result as an open investigation. Repeat on other driver versions and after resume without changing GPU settings.

## Repeat locally

Run from the repository root with trusted binaries and Python 3. The harness prints JSON lines and starts and terminates only its own test instance. It does not install anything. Use a normal desktop session. Avoid touching the window during the measurement and compare matching sample counts. For a GPU preflight on an NVIDIA machine, the second command waits up to 120 seconds for three consecutive seconds of reported suspension. Timeout means inconclusive. It never forces the GPU to sleep.

```sh
python3 tools/measure.py ./powerlens --seconds 40 --phases desktop
python3 tools/measure.py ./powerlens --wait-suspended 120 --seconds 20 --phases control desktop control recorder control
python3 tools/measure.py ./powerlens --phases collector full
python3 tools/trace_gpu.py ./powerlens
python3 -m unittest discover -s tools
```

Use the 0.1.1 native binary for the recorder, full and trace modes. The optional trace requires strace and permission to trace its own child. Run without root. It aggregates only file-open and ioctl events. No raw trace is retained. The original release only supports desktop and collector. Both benchmark profiles include real sensor reads. SQLite data, settings and cache directories are temporary. Keep disclosure of kernel, timestamps and PCI addresses in mind before sharing output.

For the reversed-order native comparison, use `bash tools/compare.sh ./original ./powerlens > runs.jsonl`. The separate X11 comparison used a temporary Xvfb display with the GLX extension disabled, Mesa software rendering, fresh profiles, no input, 1280×900 display and the same seven observations per run. Neither Xvfb nor strace is an application dependency.
