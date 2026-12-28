# Desktop interface check · 0.1.2

The release builds ran sequentially on the same laptop using the [isolated display protocol](../BENCHMARK.md#isolated-idle-comparison). Each ran with a fresh temporary profile, a ten-second interval, 13 seconds of warm-up and 30 seconds of idle measurement. CPU is the process tree’s share of one logical core. Memory is the median of seven proportional set size measurements. The display server is excluded.

| Build | CPU | PSS | Machine CPU | NVIDIA checks | Active checks | NVIDIA handles observed |
|---|---:|---:|---:|---:|---:|---:|
| 0.1.1 | 0.733% | 166.71 MiB | 10.5% | 88 | 53 | 0 |
| 0.1.2 | 0.767% | 184.24 MiB | 5.27% | 88 | 88 | 0 |

The GPU checks include startup. At each half-second observation the harness read PCI runtime status and the active and suspended time counters. File descriptors were checked at seven process snapshots. See the [raw data and per-device verdicts](ui-check.json).

One short pair cannot establish a lasting change in overhead or guarantee that other sessions will stay suspended. Other applications were running. There was no power policy change. Two earlier exploratory runs are recorded separately as during-build and with-client. Both overlapped another PowerLens instance, and the former overlapped compilation. They are excluded from the comparison.

The new interface used 17.53 MiB more median PSS in this pair. The CPU difference was one clock tick (22 versus 23 ticks). NVIDIA became active during the old build’s run and was active throughout the new build’s run. These measurements cannot attribute the transition. In the separate with-client run of 0.1.2, NVIDIA remained suspended across all 88 checks for 43 seconds with unchanged runtime active time. No NVIDIA device handles appeared at any of the seven snapshots in each run.
