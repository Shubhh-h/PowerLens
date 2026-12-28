# Contributing
Build from the README, then run the workflow checks locally. Include the kernel ABI reference and a small, synthetic regression fixture with each new provider. Document units, reset behavior and unsupported states. Compare runtime accounting before and after collecting data on a suspended device. Avoid adding polling tools or privileges. Keep process names out of persisted records. Submit focused patches under MIT.

## Interface regression checks

1. Open the native build at 1080 × 740 and tile it to 958 px and 720 px wide. Check the three theme choices with the keyboard. At the narrowest width each navigation icon should retain a tooltip and accessible name.
2. Go from Sleep analysis to History, then to Battery. Repeat three times. Only Sleep analysis should have the sleep interval description. History should show one pager and Battery should have none.
3. In Overview expand a finding. Check that new samples preserve the expansion while the finding persists. Multiple hot sensors should share one finding with all readings listed inside.
4. Open the missing readings link. Check the Missing filter, expand a row, search for a kernel identifier, then clear the filter with Escape. All should restore measured rows too.
5. Compare the processor plot against History. No line should bridge a missing CPU observation or an interruption over 65 seconds. After launch the first CPU delta can take one sampling period.
