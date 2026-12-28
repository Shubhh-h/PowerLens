"""Cross-check a trusted PowerLens binary with strace. No root required.

Only the launched process and its children are traced. Never attach to other
clients. Raw trace lines are consumed in memory and discarded. An optional
desktop run uses a fresh temporary profile and exits after the given duration.
"""
import argparse
from collections import Counter
import os
from pathlib import Path
import re
import subprocess
import tempfile
import threading

from measure import Trace, clock, wait_suspended

KNOWN = {"class", "device", "vendor", "drm", "runtime_active_time",
         "runtime_suspended_time", "runtime_status", "enabled"}


def classify(line, hits, nodes, addresses):
    # With strace -y a path can appear as a quoted argument, the return fd
    # or the target of an ioctl. Count a single syscall only once.
    if any(node in line and (node == "/dev/nvidia" or
                             re.search(re.escape(node) + r'(?![A-Za-z0-9_-])', line))
           for node in nodes):
        hits["nvidia_device_events"] += 1
        if "ioctl(" in line:
            hits["nvidia_ioctl_events"] += 1
    if "/dev/dri/" in line:
        hits["dri_device_events"] += 1
    if "/proc/driver/nvidia" in line:
        hits["nvidia_proc_events"] += 1
    if any("/" + name + "/" in line for name in addresses):
        attr = line.split('"')[1].rsplit("/", 1)[-1] if '"' in line else ""
        hits["pci_" + (attr if attr in KNOWN else "other")] += 1
    if "openat(" in line:
        hits["openat"] += 1


def run(binary, flag, seconds=0):
    trace = Trace()
    if not trace.rows:
        raise SystemExit("No accessible NVIDIA display function.")
    nodes = ["/dev/nvidia"] + [
        "/dev/dri/" + node.name for d in trace.rows for node in (d / "drm").glob("*")
    ]
    addresses = [d.name for d in trace.rows]
    hits = Counter(nvidia_device_events=0, nvidia_ioctl_events=0,
                   dri_device_events=0, nvidia_proc_events=0, pci_enabled=0)
    command = ["strace", "-f", "-qq", "-s", "256", "-y", "-e",
               "trace=open,openat,openat2,ioctl"]
    if flag == "desktop":
        # Trace the timeout wrapper too so the child has a bounded lifetime.
        command.extend(["timeout", "--kill-after=5s", f"{seconds}s", str(binary)])
    else:
        command = ["timeout", "60s", *command, str(binary), flag]
    with tempfile.TemporaryDirectory(prefix="powerlens-trace-") as tmp:
        env = os.environ.copy()
        for k in ("CONFIG", "DATA", "CACHE", "STATE"):
            env[f"XDG_{k}_HOME"] = str(Path(tmp) / k)
        with subprocess.Popen(command, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
                              text=True, errors="replace") as child:
            # Keep sampling even when the application blocks between scans.
            done = threading.Event()

            def sample():
                while not done.wait(0.5):
                    trace.sample()

            observer = threading.Thread(target=sample)
            observer.start()
            try:
                for line in child.stderr:
                    classify(line, hits, nodes, addresses)
                code = child.wait()
            finally:
                done.set()
                observer.join()
            complete = (code == 124 and clock() - trace.start >= seconds and
                        hits["pci_runtime_status"] >= 2) if flag == "desktop" else code == 0
            if not complete or not hits["openat"] or not hits["pci_runtime_status"]:
                raise SystemExit("Incomplete syscall trace. Check strace and tracing permissions.")
    trace.emit("trace " + flag, hits=dict(hits))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    parser.add_argument("--desktop-seconds", type=int, default=0, metavar="SECONDS",
                        help="also trace a disposable desktop session for at least 15 seconds")
    parser.add_argument("--wait-suspended", type=int, default=0, metavar="SECONDS",
                        help="wait once for 3 s of continuous NVIDIA suspension before starting")
    args = parser.parse_args()
    if args.desktop_seconds and args.desktop_seconds < 15:
        parser.error("use at least 15 seconds for the desktop")
    if args.wait_suspended and args.wait_suspended < 3:
        parser.error("use at least 3 seconds for preflight")
    target = args.binary.resolve(strict=True)
    if args.wait_suspended:
        wait_suspended(args.wait_suspended)
    for mode in ("--benchmark", "--benchmark-full"):
        run(target, mode)
    if args.desktop_seconds:
        run(target, "desktop", args.desktop_seconds)
