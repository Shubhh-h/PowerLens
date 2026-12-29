"""Count a disposable PowerLens window's Wayland commits and pointer events.

This diagnostic runs separately from the uninstrumented benchmark. No raw
protocol lines or pointer coordinates are written. Use only a trusted binary.
"""
import argparse
from collections import Counter
import hashlib
import os
from pathlib import Path
import re
import subprocess
import tempfile
import threading
from measure import Trace, clock, tree, wait_suspended, HZ

EVENT = re.compile(rb'\b(wl_surface|wl_pointer)(?:@|#)\d+\.(commit|damage|damage_buffer|motion|enter)\(')


def measure(binary, seconds):
    with tempfile.TemporaryDirectory(prefix="powerlens-frames-") as temp:
        env = os.environ.copy()
        env["WAYLAND_DEBUG"] = "client"
        for key in ("CONFIG", "DATA", "STATE", "CACHE"):
            env[f"XDG_{key}_HOME"] = str(Path(temp) / key)
        trace = Trace()
        proc = subprocess.Popen([binary], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        buckets = [Counter() for _ in range(seconds // 5)]

        def count():
            for line in proc.stderr:
                event = EVENT.search(line)
                if event:
                    index = int((clock() - trace.start) / 5)
                    if index < len(buckets):
                        buckets[index][event[2].decode("ascii")] += 1

        observer = threading.Thread(target=count, daemon=True)
        observer.start()
        times = []
        try:
            for i in range(len(buckets)):
                trace.until(trace.start + 5 * (i + 1))
                if proc.poll() is not None:
                    raise RuntimeError("PowerLens exited early")
                times.append({key: t for key, (t, _, _) in tree(proc.pid, set()).items()})
        finally:
            proc.terminate()
            proc.wait(timeout=10)
            observer.join(timeout=4)
        if observer.is_alive() or not buckets[0]["commit"]:
            raise RuntimeError("No complete Wayland trace. Check the display backend.")
        if any(s.keys() != times[0].keys() for s in times):
            raise RuntimeError("Process tree changed. Repeat the trial.")
        trace.emit("Wayland", sha256=hashlib.sha256(binary.read_bytes()).hexdigest(),
                   hz=HZ, bucket_s=5, events=buckets,
                   cpu_ticks=[sum(t.values()) - (sum(times[i-1].values()) if i else 0)
                              for i, t in enumerate(times)])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    parser.add_argument("--seconds", type=int, default=30)
    parser.add_argument("--wait-suspended", type=int, default=0)
    args = parser.parse_args()
    if not os.environ.get("WAYLAND_DISPLAY"):
        parser.error("run on a Wayland desktop")
    if args.seconds < 10 or args.seconds % 5 or args.wait_suspended and args.wait_suspended < 3:
        parser.error("use a multiple of five seconds (at least ten), and a preflight of 3 s or more")
    if args.wait_suspended:
        wait_suspended(args.wait_suspended)
    measure(args.binary.resolve(strict=True), args.seconds)
