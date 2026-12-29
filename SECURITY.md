# Security
Report vulnerabilities privately through GitHub security advisories once enabled. Until then contact the repository maintainer privately before disclosing sensitive details. Never attach personal logs publicly. Include version, effect and minimal reproduction.

Run as a regular desktop user. Local storage is plaintext. IPC accepts fixed intervals, retention choices, a pagination timestamp and bounded report text with a fixed extension list. Reports use exclusive creation in the application directory. No shell or remote content is required. System counters and process names are untrusted. Review changes to permissions, file handling and diagnostic persistence carefully.

## Local diagnostics
The benchmark harness launches a binary provided by the operator. Use only trusted binaries. XDG paths are redirected to a temporary profile. The harness reads process accounting only for its test tree and produces aggregate figures, kernel version, PCI addresses, times and executable hashes. Never publish raw system or process traces. The recorder and desktop coordinate via advisory files in the local application directory. No system service or login hook is created.

The Wayland diagnostic counts protocol events in memory. It keeps neither pointer coordinates nor the raw protocol stream. The device-access diagnostic likewise retains only counters. Both apply to the launched test application. On Windows and macOS process enumeration is restricted to detailed views. The local database and reports remain unencrypted on all platforms. The supplied local binaries are unsigned. Verify the release checksums against a trusted copy before running them.
