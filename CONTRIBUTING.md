# Contributing
Build from the README, then run the workflow checks locally. Include the kernel ABI reference and a small, synthetic regression fixture with each new provider. Document units, reset behavior and unsupported states. Compare runtime accounting before and after collecting data on a suspended device. Avoid adding polling tools or privileges. Keep process names out of persisted records. Submit focused patches under MIT.

## Interface regression checks

1. Open the native build at 1080 × 740 and tile it to 958 px and 720 px wide. Check the three theme choices with the keyboard. At the narrowest width each navigation icon should retain a tooltip and accessible name.
2. Go from Sleep analysis to History, then to Battery. Repeat three times. Only Sleep analysis should have the sleep interval description. History should show one pager and Battery should have none.
3. Open a finding in Overview. Confirm that Issues selects the same item and preserves it through the next sample. Test Errors and Review separately. Multiple hot sensors should share one finding with all readings listed inside.
4. Open the missing readings link. Check the Missing filter, expand a row, search for a kernel identifier, then clear the filter with Escape. All should restore measured rows too.
5. Compare the processor plot against History. No line should bridge a missing CPU observation or an interruption over 65 seconds. After launch the first CPU delta can take one sampling period.
6. On a GPU row choose **View readings**, confirm the filter has the right PCI address, and return to Overview. Use Home, End and the arrow keys on both chart types.
7. At a full page boundary, advance History by one scan. The oldest row must move to the next page. Expand a sample and confirm its detail stays attached to the right time.

## Offline browser suite

Build with `npm ci && npm run build`. With a compatible Chromium executable, run `CHROME_PATH=/path/to/chromium npm run test:ui`. The default Playwright Chromium cache is used if the variable is absent. The browser binary is separate from project dependencies.

The test intercepts requests for a reserved test origin and returns files from the local production build. A test-only channel supplies synthetic data. All preferences, timestamps, paired recordings, errors and export requests belong to a disposable context. This verifies browser behavior, including 66 page and width combinations. Also launch the native release to exercise the actual IPC, WebKit and Linux providers. Keep test data out of screenshots and benchmarks.


## Platform checks

The workflow runs on Linux, Windows, Apple silicon and Intel macOS. Only manual dispatch packages native bundles. Test packaged builds on the corresponding OS before describing them as supported in production. Confirm a first scan without a CPU delta, a populated second scan, no fabricated readings without a battery, accurate sleep handling after resume, local History and an export. Verify the no-window recorder exits when the desktop takes over. Use the Linux-only Wayland and PCI tests from [the benchmark](docs/benchmark-0.2.0.md) for Hyprland changes.
