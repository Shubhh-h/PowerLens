"""Optional syscall cross-check of both collectors on a trusted PowerLens >=0.1.1.

Only the launched benchmark process and its children are traced. Never attach to
other clients. Raw trace lines are consumed in memory and discarded.
"""
import argparse
from collections import Counter
from pathlib import Path
import subprocess

from measure import Trace

KNOWN = {"class", "device", "vendor", "drm", "runtime_active_time",
         "runtime_suspended_time", "runtime_status"}


def classify(line, hits, nodes, addresses):
    if any(node in line for node in nodes):
        hits["nvidia_device_events"] += 1
    if "/dev/dri/" in line:
        hits["dri_device_events"] += 1
    if "/proc/driver/nvidia" in line:
        hits["nvidia_proc_events"] += 1
    if any("/" + name + "/" in line for name in addresses):
        attr = line.split('"')[1].rsplit("/", 1)[-1] if '"' in line else ""
        hits["pci_" + (attr if attr in KNOWN else "other")] += 1
    if "openat(" in line:
        hits["openat"] += 1


def run(binary, flag):
    trace = Trace()
    if not trace.rows:
        raise SystemExit("No accessible NVIDIA display function.")
    nodes = ["/dev/nvidia"] + [
        "/dev/dri/" + node.name for d in trace.rows for node in (d / "drm").glob("*")
    ]
    addresses = [d.name for d in trace.rows]
    hits = Counter(nvidia_device_events=0, dri_device_events=0, nvidia_proc_events=0)
    command = ["timeout", "60s", "strace", "-f", "-qq", "-s", "256", "-y",
               "-e", "trace=open,openat,openat2,ioctl", str(binary), flag]
    with subprocess.Popen(command, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
                          text=True, errors="replace") as child:
        for line in child.stderr:
            classify(line, hits, nodes, addresses)
        if child.wait() or not hits["openat"] or not hits["pci_runtime_status"]:
            raise SystemExit("Incomplete syscall trace. Check strace and tracing permissions.")
    trace.emit("trace " + flag, hits=dict(hits))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    args = parser.parse_args()
    for mode in ("--benchmark", "--benchmark-full"):
        run(args.binary.resolve(strict=True), mode)
