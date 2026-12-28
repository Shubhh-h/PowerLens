# Local observations · 2026-12-28
EndeavourOS, Hyprland, kernel 7.3.10-arch1-1, Intel i5-11300H and hybrid Intel/NVIDIA graphics. AC connected. These are short samples on a working desktop with other applications running.

| Measurement | Result |
|---|---|
| Release executable --benchmark, 30 consecutive scans, no GUI or database | 548.92 ms elapsed, 18.30 ms per scan |
| Same process including startup, Linux child resource usage | 0.117 s user + 0.413 s system, 42,988 KiB peak RSS |
| Visible release window, default period, from second 4 to 25 | 57 ticks at 100 Hz across three readable processes, about 2.7% of one logical CPU |
| Summed proportional set size from smaps_rollup at those endpoints | 263,946 and 263,965 KiB, about 258 MiB |

For the desktop sample, enumerate descendants through each task's children file, sum utime and stime in /proc/PID/stat and repeat after 21 seconds. Short-lived workers may be missed. PSS apportions shared mappings. This is a short observation, not a long-term idle or energy benchmark. WebKit memory and idle activity warrant profiling before a stable release.

The NVIDIA runtime_active_time counter was unchanged at 2,150,879 ms across the final backend benchmark. It remained at 2,172,315 ms across two 14-second packaged startup checks and the desktop usage interval. In a separate GUI capture during packaging it advanced from 2,150,879 to 2,154,695 ms. Background activity also changed the counter outside tests. No causal conclusion or universal wake-free guarantee is justified. Compare repeated alternating collector-on and collector-off windows under an isolated workload before making that claim.

The CPU package reached 98–99°C during compilation and cooled into the 60s after build and packaging. This was a build workload. No cooling controls were changed.
