# PowerLens 0.1.3 on a hybrid Intel and NVIDIA laptop

The final 0.1.3 executable saved **25.96 MiB of median proportional memory (14.2%)** against 0.1.2 across six matched runs. This includes the updated interface and a change to WebKit display timing. No system power profile, GPU setting, driver, service or host memory policy was changed.

| Native release | Median tree PSS | Range of run medians | Median idle CPU, one core | Median ticks per 40 s |
|---|---:|---:|---:|---:|
| 0.1.2 | 182.80 MiB | 178.37–183.52 | 0.475% | 19 |
| 0.1.3 | 156.84 MiB | 156.49–161.43 | 0.375% | 15 |

One clock tick in this window is 0.025 percentage points of one logical core. The CPU difference is four ticks. The ranges touch, machine load varied and the samples were short. Treat both versions as below 0.6% of one core in these runs. These AC-connected tests do not establish a change in battery life.

## What ran

Tests ran on 28 December 2026 UTC with Linux 7.3.10-arch1-1, GTK 3.24.52 and WebKitGTK 2.54.6. Each run launched the native executable in a fresh profile, showed Overview at 1080 × 740 and recorded six real samples over 50 seconds at the default ten-second interval. No other PowerLens instance ran concurrently. A private X11 display with GLX disabled and a software-only Mesa environment held the display configuration constant. This isolates the app from tiling changes. Production users do not need those test settings.

After 13 seconds of warm-up, the harness measured the same three processes at seven points over 40 seconds. Each point sums proportional set size from `/proc/PID/smaps_rollup`. PSS divides shared pages among their users. Each run uses the median of its seven sums. The table above reports the median across three runs per release. CPU adds the change in user and system ticks across the surviving process tree, then divides by elapsed seconds and 100 ticks per second. System-wide CPU includes unrelated activity. The X server, compositor and short-lived processes outside the snapshots are excluded. The [raw records](measurements-0.1.3.json) include executable digests, individual PSS samples, CPU ticks and PCI runtime counters.

| Run | Version | PSS MiB | CPU % | Ticks | System CPU % | Active checks of 112 | NVIDIA active ms added | NVIDIA handles seen |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 3d | 0.1.3 | 156.84 | 0.45 | 18 | 15.11 | 108 | 51678 | 0 |
| 2d | 0.1.2 | 178.37 | 0.475 | 19 | 29.81 | 112 | 53038 | 0 |
| 2e | 0.1.2 | 183.52 | 0.45 | 18 | 30.92 | 112 | 53030 | 0 |
| 3e | 0.1.3 | 161.43 | 0.375 | 15 | 20.02 | 112 | 53028 | 0 |
| 3f | 0.1.3 | 156.49 | 0.325 | 13 | 18.93 | 112 | 53027 | 0 |
| 2f | 0.1.2 | 182.8 | 0.5 | 20 | 26.77 | 112 | 53070 | 0 |

The six runs alternate which version goes first in each pair. An earlier nine-run series with a pre-release build measured 217.45 MiB for 0.1.2, 203.96 MiB for 0.1.1 and 153.21 MiB for the candidate. Those measurements remain under `candidate_series` in the raw records. The candidate still opened a DRM node briefly on startup. After removing that access, we repeated the comparison with the final executable. The 0.1.2 baseline shifted significantly between sessions. PSS can change with file-backed memory sharing and the rest of the desktop workload. The headline uses only the final series.

## Where the savings came from

The laptop's transparent huge page policy was already `always`. In exploratory runs of 0.1.2, requesting regular pages only for the process and its children brought the two run medians to 169.55 and 172.75 MiB. Adding an interpreter-only JavaScript setting gave 156.02 and 154.44 MiB. Those shorter trials informed the design. They are separate from the six measurements above. Savings on a host whose policy already favors ordinary pages may be smaller.

The new build also disables unused media features, delivers borrowed sensor rows through IPC, fetches compact plot columns and defers the History and Experiments code. History fetches just the newest rows after the initial page. The sampling intervals and available sensor groups stayed the same. See [the implementation notes](../ARCHITECTURE.md#memory-and-chart-data-in-013).

## NVIDIA evidence

The test reads the kernel's [runtime PM accounting](https://docs.kernel.org/power/runtime_pm.html) for PCI function `0000:01:00.0`. Every half second it reads the state and the active and suspended millisecond counters. A clean interval requires continuous suspended observations, unchanged active time and monotonically rising suspended time within 2% or 25 ms of the elapsed time, whichever allowance is larger. A suspended status by itself can miss an intervening wake.

### Why the release changed

The original 67-second candidate trace stayed suspended but caught one brief open of the NVIDIA primary display node and two display resource queries at startup. None appeared in the later descriptor snapshots. WebKit's [display refresh selection](https://github.com/WebKit/WebKit/blob/main/Source/WebKit/UIProcess/glib/DisplayVBlankMonitor.cpp) supports an in-process timer. The release now uses that path by default. The change affects WebKit display refresh timing in PowerLens only. It does not change sensor cadence, disable any graphics hardware or modify compositor settings.

### Limits of the measurements

Run 3d started suspended and the device became active about 1.35 seconds into the run. The remaining five runs began active. No NVIDIA descriptors were seen in any of the 21 snapshots of the final executable. A transition cannot be attributed from counters or periodic snapshots alone. During the earlier series, one transition coincided with the candidate desktop and another with the recorder. Both older releases also overlapped active periods. In an initial 35-second control with PowerLens closed, NVIDIA was active in all 72 checks. Intervals that start active cannot establish whether the app wakes a sleeping device.

### Final executable trace

Under the isolated display, 30 standard and 30 detailed scans made no opens or ioctls on NVIDIA or DRM device nodes, and no accesses under `/proc/driver/nvidia`. Each batch read the three NVIDIA runtime attributes 30 times. A further 77-second trace followed the desktop process and its descendants through Overview, History, Sensor Doctor, Sleep analysis and Experiments. It covered nine runtime readings, including detail mode. The trace counted zero NVIDIA and zero DRM device events. The GPU was already active throughout these checks. The trace establishes which device paths the app accessed during the test. It does not establish the cause of system-wide GPU activity.

### Collector CPU

Three separate batches of 30 back-to-back scans per version gave median process CPU costs of 8.98 ms (0.1.2) and 9.28 ms (0.1.3) per standard scan. For detailed scans they measured 29.93 ms and 27.07 ms respectively. These include process startup, exclude GTK and SQLite, and overlapped package compression. The desktop series above ran separately. Desktop CPU includes rendering and IPC. The synthetic scan rate in these short stress tests differs from normal use.

### Recorder and packaged builds

The final standalone recorder needed **16.52 MiB PSS** in a separate 28-second launch. No CPU tick elapsed in the 15-second measurement interval. This is below the resolution of this short check. Recording omits the WebView and process inspection. The GPU stayed active in the recorder and in 15-second controls on either side of it.

Independent 23-second tests of the extracted Arch, Debian and AppImage bundles each wrote three readings and showed no NVIDIA handles in seven process snapshots. Median PSS was 159.52, 156.52 and 190.95 MiB respectively. These single launch tests are for packaging validation. They are excluded from the matched comparison. The AppImage carries its own libraries. The native executable or Arch package is the better fit on the tested EndeavourOS laptop for lower memory use.

### Startup with the timer enabled

Before rebuilding, the same candidate with the timer option supplied at launch was tested for six seconds each under isolated X11 and Hyprland. Both started and ended suspended. NVIDIA active time was unchanged at 5,918,389 ms. Suspended time increased by 6,024 and 6,023 ms respectively. The Hyprland startup used the integrated Intel render node. The NVIDIA display and render nodes were absent from these startup traces. These two short checks used power readings at the start and end only. They demonstrate the timer configuration on this graphics stack, without covering an extended monitoring session. The delivered executable sets that same option by default unless an existing environment value overrides it.

### Existing Hyprland session

The shipped executable was also launched normally, without the X11 test environment. It opened at 958 × 1078 using the existing five-second interval. The PCI function was already active during all 32 checks in the 15 seconds before launch and remained active through all 148 checks in the following 73 seconds. Seven samples of the process tree found no NVIDIA device handles. The latest database row was three seconds old at the end of the run.

On this live desktop the first 60-second measurement after warm-up used **193.90 MiB PSS and 12.17% of one core**. A 30-second follow-up gave **195.08 MiB and 4.26%**. CPU varied sharply within that interval. The desktop was available for normal interaction. The second window also overlapped the beginning of another collector test. We could not isolate the reason for these bursts. The visible session has a different display stack, profile and sample interval from the matched trials. It cannot establish a native Hyprland CPU reduction. Further testing under a controlled Wayland workload is warranted.

A four-minute preflight failed to find three continuous seconds of NVIDIA suspension. No attempt was made to force a transition, close another application, change power policy or call a GPU management utility.

A separate 23-second trace of a fresh Hyprland window followed the final release and its children. It counted **zero NVIDIA device opens or ioctls**, 154 DRM events on non-NVIDIA nodes and zero accesses under `/proc/driver/nvidia`. Two additional 30-scan batches of the standard and detailed collectors had zero GPU device events. The trace ran separately from the controlled measurements, with the user's live app also open. Only the fresh instance was traced. The actual desktop stack uses graphics services even when the WebView requests software rendering.

**Conclusion.** The traces found no direct NVIDIA device access by the final desktop or collectors on this laptop. The timer configuration passed short suspended startup checks. The final live run began active, so these observations cannot guarantee that launching or monitoring will never wake the GPU. An already active device or an increase in active time can have multiple causes.
## Reproduce the comparison

Use trusted local binaries. The following sequence runs each version three times. It opens a fresh profile for each test and terminates only the instance it started. Run the same display configuration for every trial and keep the power source and workload steady. The numbers above used a dedicated Xvfb server with GLX disabled, the X11 GTK backend, Mesa software rendering and a single Mesa EGL vendor. The extra display isolation is optional. A normal desktop gives results specific to that session.

```bash
old=../v0.1.2/powerlens
new=../v0.1.3/powerlens
for bin in "$new" "$old" "$old" "$new" "$new" "$old"
do
  python3 tools/measure.py "$bin" --seconds 40 --phases desktop
done
python3 tools/measure.py "$new" --phases collector full
python3 tools/measure.py "$new" --wait-suspended 120 --seconds 20 --phases control desktop control recorder control
python3 tools/trace_gpu.py "$new" --wait-suspended 120 --desktop-seconds 77
```

The optional trace requires `strace` and permission to trace a child. It uses no administrative privileges. The PM preflight waits for a naturally suspended three-second window. A timeout is inconclusive. The desktop trace ends its own temporary instance after the specified duration. Only aggregated counters are retained. A kernel, driver or WebKit change can alter behavior, as can an external display. Repeat the check after changes to the graphics stack.
