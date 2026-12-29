# PowerLens 0.2.0 on Hyprland

29 December 2026 · EndeavourOS x86-64 · Linux 7.3.10-arch1-1 · Intel Core i5-11300H · Intel and NVIDIA hybrid graphics · AC power

## What changed

The new desktop used **57.3 MiB less proportional memory** on this laptop. The largest CPU improvement came during the redraw burst after opening the window. Quiet CPU usage was already low and the difference between builds was one accounting tick across both trials. The NVIDIA display function stayed runtime-suspended through the controlled checks. A later live session recorded a wake with unknown attribution. [Download the aggregate measurements](measurements-0.2.0.json) for the executable hashes, per-process tick counts, PSS samples, power state and device trace totals.

| Measurement | 0.1.3 | 0.2.0 |
|---|---:|---:|
| Process-tree PSS, run 1 | 215.18 MiB | 157.87 MiB |
| Process-tree PSS, run 2 | 215.53 MiB | 158.24 MiB |
| Median of the two run medians | 215.36 MiB | 158.06 MiB |
| Warm CPU, run 1 | 0.250% | 0.250% |
| Warm CPU, run 2 | 0.275% | 0.300% |
| First 10 s, Wayland surface damage requests | 188 | 6 |
| First 10 s, application CPU time in the Wayland diagnostic | 0.99 s | 0.45 s |
| Following 15 s, surface damage requests | 2 | 2 |

### Warm window

We ran the two 0.1.3 launches first, then two 0.2.0 launches on the same desktop. Each used a new temporary profile, a visible Overview, the default 10-second period and a 13-second warm-up. The tested release binaries had no capture feature. The harness checked a stable tree including both WebKit helpers, sampled proportional set size seven times over 40 seconds and read user plus kernel CPU ticks. A full logical CPU is 100%. The kernel reported 100 ticks per second. Each trial wrote six real samples spanning 50 seconds. No Wayland logging or syscall tracing ran during the matched windows.

PSS assigns a fraction of each shared page to the process. Other software sharing libraries, scheduling and compositor activity can change these figures. This short, sequential test measures the app on one desktop. It cannot predict battery life. In an earlier separate session the old release reached 4.05% CPU and 189.67 MiB. Comparing that single busy run with the quiet runs would overstate the idle CPU gain.

### Redraw burst

A separate 25-second run per release counted the client's Wayland surface requests and process CPU ticks in five-second buckets. Both launches had two pointer-enter events and no pointer motions. Damage requests fell by 96.8% in the first ten seconds and CPU time fell by 54.5%. A damage request marks content for repaint. It is not a count of physical frames displayed. Both applications settled to two damage requests over the remaining 15 seconds.

The new Linux launcher asks for a conventional draggable GTK scrollbar. Previously a fading overlay could repeatedly invalidate the software-painted window. It also avoids unnecessary EGL vendor discovery in the software-rendered window. These are process-local defaults. Explicit overrides take precedence. No system settings were changed.

To check the cause we ran the **same 0.2.0 executable** twice with a temporary profile. Enabling overlay scrolling only for the first child process reproduced 187 damage requests and 1.06 CPU seconds in ten seconds. Launching with the new default produced 6 requests and 0.46 CPU seconds. The visual hierarchy, data collection and fonts were identical in this test.

### Collector cost

The collector ran 30 consecutive scans in each of four batches per profile and version. The order alternated between releases. Median process CPU time, including startup, fell from **164.17 to 142.59 ms** per standard batch, or **13.1%**. Detailed batches changed from 343.33 to 340.00 ms, within the variation between runs. The Linux provider now caches immutable identity fields and rebuilds them after resume. Detailed scans still enumerate accessible process I/O and handle information. The number of running processes and concurrent isolated package checks affect this workload.

### Recording without the window

The foreground recorder used 20.52 MiB median PSS in a separate 15-second sample after warm-up. It wrote three real records in total and registered no whole CPU tick during measurement. Short runs cannot resolve costs below one tick. It is available with `./powerlens --record` when only history is needed.

## Suspended NVIDIA check

The test waited for the NVIDIA display function at `0000:01:00.0` to be runtime-suspended. We read its [kernel runtime power accounting](https://docs.kernel.org/power/runtime_pm.html) about twice per second, including launch. A state change or an increase in the active counter counts as activity, even when a wake fits between polls. Missing or inconsistent accounting is inconclusive. This is a GPU runtime test with the laptop awake. No system suspend or forced GPU state was used.

| 0.2.0 phase | Runtime checks | Active readings | Active counter increase |
|---|---:|---:|---:|
| Two desktop trials, including warm-up | 224 | 0 | 0 ms |
| Wayland diagnostic | 52 | 0 | 0 ms |
| 30 standard and 30 detailed scans under tracing | 12 | 0 | 0 ms |
| Desktop and children under tracing, 35 s | 71 | 0 | 0 ms |
| Foreground recorder, including warm-up | 58 | 0 | 0 ms |
| **Total excluding preflight and controls** | **417** | **0** | **0 ms** |

The active counter held at 298,193 ms. Suspended time continued advancing. Both 15-second recorder controls were quiet. No sampled descriptor matched the NVIDIA nodes. A separate child-following trace covered opens and ioctls for the collectors and desktop. It saw 64 accesses to the runtime status attribute in total, zero NVIDIA device events, zero NVIDIA ioctl events, zero DRM device events and zero reads of connector enablement. Detailed scans enumerated DRM names to match existing descriptors. Raw traces and pointer coordinates were discarded.

These observations apply to the tested driver, workload and display routing. A prior 0.1.3 experiment with a process-only EGL override overlapped a power-source change and 21,389 ms of active time. No sampled NVIDIA handles were found and the cause is unknown. The raw aggregates include this run separately. External displays, other clients and different drivers need their own observations. The test does not guarantee a GPU can never wake.

## Normal profile after launch

The final native Wayland window was visible at 958 × 1078. Its existing profile recorded at five-second intervals. We left the app open. Three partly overlapping observation windows on that same process measured 5.39% CPU and 162.7 MiB PSS over 18 seconds, 1.56% CPU and 175.5 MiB PSS over 18 seconds, 0.00% CPU and 175.5 MiB PSS over 12 seconds. Input and navigation were uncontrolled. Additional CPU bursts remain possible and their cause in this session is unknown. These observations are separate from the fresh-profile idle comparison. During these three windows the NVIDIA active-time counter stayed flat and no NVIDIA descriptors were found.

### Later GPU activity in the open app

After the initial live checks, the history interval changed from five to sixty seconds. At 09:58:22 UTC the NVIDIA state was suspended. At 09:59:22 it was active with 23.96% active time over that minute. At 10:00:22 it was suspended again with 82.91% active time over the second minute. The kernel active counter advanced from 298,193 to 362,314 ms, or **64.121 seconds** in total. The first active observation already included about 14 seconds of activity since the previous reading, consistent with a wake between scheduled samples. There was no syscall trace during that gap, so the initiating process is unknown. The later live observation rules out any claim of continuous suspension while the app was open. It does not establish that PowerLens caused the wake.

After the GPU returned to sleep, two further checks covered 104 state observations. The last check spanned a new history write. Active time held at 362,314 ms, with no sampled NVIDIA handles. The live process tree measured 189.51 MiB PSS and 0.11% of one core over 36 seconds. Library sharing, profile and cadence differed from the benchmark above.

## Package validation

The extracted Arch, Debian and AppImage builds each ran for 23 seconds on an isolated software-rendered X11 display on the same laptop. Each wrote three history rows. No GPU activity was observed in these checks. They used a different display backend, so their numbers are excluded from the Hyprland comparison. The Windows ZIP passed an archive integrity check and includes an x64 PE executable and x64 WebView2 loader. Windows and macOS native behavior remains untested.

## Reproduce on Linux

Use trusted local binaries. Replace the example path with each release. Keep the same window dimensions, workload, power source, interval and display session. Let runtime suspension occur naturally. The tracing step requires an available `strace` and permission to trace child processes.

```sh
app=../v0.2.0/powerlens
python3 tools/measure.py "$app" --wait-suspended 60 --seconds 40 --phases desktop
python3 tools/measure.py "$app" --wait-suspended 60 --seconds 40 --phases desktop
python3 tools/wayland_frames.py "$app" --seconds 25 --wait-suspended 45
GTK_OVERLAY_SCROLLING=1 python3 tools/wayland_frames.py "$app" --seconds 15 --wait-suspended 35
python3 tools/wayland_frames.py "$app" --seconds 15 --wait-suspended 35
python3 tools/measure.py "$app" --phases collector full
python3 tools/trace_gpu.py "$app" --wait-suspended 90 --desktop-seconds 35
python3 tools/measure.py "$app" --wait-suspended 45 --seconds 15 --phases control recorder control
```

The tools redirect test profiles to temporary directories. A failed preflight means the test could not begin from a confirmed suspended state. Never change power policy to make a test pass.
