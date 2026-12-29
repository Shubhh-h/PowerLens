import unittest
from measure import verdict


class RuntimeAccounting(unittest.TestCase):
    def test_continuous_suspend(self):
        self.assertEqual(verdict([("suspended", 200, 0), ("suspended", 200, 1000)], 1),
                         "no observed wake")

    def test_subpoll_wakeup(self):
        self.assertEqual(verdict([("suspended", 200, 0), ("suspended", 201, 999)], 1),
                         "activity or state change")

    def test_incomplete_or_reset(self):
        self.assertEqual(verdict([None], 1), "unavailable")
        for samples in [
            [("suspended", 1, 300), ("suspended", 1, 0)],
            [("suspended", 1, 0), ("suspended", 1, 0)],
            [("suspended", 1, 0), ("suspended", 1, 50)],
        ]:
            self.assertEqual(verdict(samples, 1), "inconclusive accounting")
        self.assertNotEqual(verdict([("active", 1, 10), ("suspended", 1, 1010)], 1),
                            "no observed wake")


class DeviceTrace(unittest.TestCase):
    def test_direct_nodes_and_accounting(self):
        from collections import Counter
        from trace_gpu import classify
        hits = Counter()
        for line in [
            'openat(AT_FDCWD, "/dev/nvidiactl", O_RDWR)',
            'ioctl(3</dev/dri/renderD141>, ...)',
            'openat(AT_FDCWD, "/sys/bus/pci/devices/0000:05:00.0/power/runtime_status", O_RDONLY)',
            'openat(AT_FDCWD, "/proc/42/fd", O_RDONLY)',
        ]:
            classify(line, hits, ["/dev/nvidia", "/dev/dri/renderD141"], ["0000:05:00.0"])
        self.assertEqual(hits["pci_runtime_status"], 1)
        self.assertEqual(hits["nvidia_device_events"], 2)
        self.assertEqual(hits["dri_device_events"], 1)

    def test_node_numbers_are_exact_and_ioctl_counts_are_separate(self):
        from collections import Counter
        from trace_gpu import classify
        hits = Counter()
        for line in [
            'openat(AT_FDCWD, "/dev/dri/card12", O_RDWR) = 7</dev/dri/card12>',
            'ioctl(3</dev/dri/card1>, ...)',
            'openat(AT_FDCWD, "/dev/dri/card1", O_RDWR) = 3</dev/dri/card1>',
            'openat(AT_FDCWD, "/sys/bus/pci/devices/0000:05:00.0/drm/card1/card1-eDP-1/enabled", O_RDONLY)',
        ]:
            classify(line, hits, ["/dev/nvidia", "/dev/dri/card1"], ["0000:05:00.0"])
        self.assertEqual(hits["nvidia_device_events"], 2)
        self.assertEqual(hits["nvidia_ioctl_events"], 1)
        self.assertEqual(hits["dri_device_events"], 3)
        self.assertEqual(hits["pci_enabled"], 1)


class WaylandEvents(unittest.TestCase):
    def test_damage_and_commit_on_both_protocol_log_formats(self):
        from wayland_frames import EVENT
        for separator in (b"@", b"#"):
            for name in (b"damage", b"damage_buffer", b"commit"):
                line = b"[1.0] -> wl_surface" + separator + b"42." + name + b"(0, 0, 42, 56)"
                self.assertEqual(EVENT.search(line).groups(), (b"wl_surface", name))

    def test_pointer_and_unrelated_messages(self):
        from wayland_frames import EVENT
        match = EVENT.search(b"wl_pointer#15.motion(12345, 12.4, 16.2)")
        self.assertEqual(match.groups(), (b"wl_pointer", b"motion"))
        for line in (b"wl_callback@5.done(0)", b"wl_surface@6.frame(1)",
                     b"wl_pointer@15.axis(1, 2, 3)", b"zwl_surface@42.damage(0)"):
            self.assertIsNone(EVENT.search(line))
