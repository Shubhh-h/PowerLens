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
