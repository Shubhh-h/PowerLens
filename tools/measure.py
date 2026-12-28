"""Run a trusted PowerLens release with a fresh profile. Print one JSON record per phase."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import resource
import sqlite3
import statistics
import subprocess
import tempfile
import time

HZ = os.sysconf("SC_CLK_TCK")
clock = time.monotonic


def nvidia():
    found = []
    for d in sorted(Path("/sys/bus/pci/devices").iterdir()):
        try:
            if ((d / "class").read_text().startswith("0x03")
                    and (d / "vendor").read_text().strip() == "0x10de"):
                found.append(d)
        except OSError:
            # Hotplug or inaccessible metadata. Missing GPUs cannot pass a test.
            continue
    return found


def verdict(samples, elapsed):
    if not samples or None in samples:
        return "unavailable"
    if any(s[0] != "suspended" for s in samples) or any(
            a[1] != b[1] for a, b in zip(samples, samples[1:])):
        return "activity or state change"
    if samples[-1][2] <= samples[0][2] or any(a[2] > b[2] for a, b in zip(samples, samples[1:])) or abs(
            samples[-1][2] - samples[0][2] - 1000 * elapsed) > max(25, elapsed * 20):
        return "inconclusive accounting"
    return "no observed wake"


class Trace:
    def __init__(self):
        self.start = clock()
        self.rows = {d: [] for d in nvidia()}
        self.sample()

    def sample(self):
        for d, rows in self.rows.items():
            p = d / "power"
            try:
                rows.append(((p / "runtime_status").read_text().strip(),
                             int((p / "runtime_active_time").read_text()),
                             int((p / "runtime_suspended_time").read_text())))
            except (ValueError, OSError):
                rows.append(None)

    def until(self, deadline):
        while (delay := deadline - clock()) > 0:
            time.sleep(min(0.5, delay))
            self.sample()

    def emit(self, phase, **extra):
        self.sample()
        elapsed = clock() - self.start
        gpu = {}
        for d, samples in self.rows.items():
            gpu[d.name] = dict(first=samples[0], last=samples[-1], checks=len(samples),
                               active_checks=sum(s is not None and s[0] == "active" for s in samples),
                               verdict=verdict(samples, elapsed))
        print(json.dumps(dict(phase=phase, duration_s=round(elapsed, 3),
                              gpu=gpu, **extra)), flush=True)


def wait_suspended(timeout):
    """Require advancing suspended time before launching the target. Never force PM."""
    deadline = clock() + timeout
    while clock() < deadline:
        trace = Trace()
        if not trace.rows:
            raise SystemExit("No accessible NVIDIA display function; test inconclusive.")
        trace.until(min(deadline, trace.start + 3))
        elapsed = clock() - trace.start
        if elapsed >= 2.99 and all(verdict(s, elapsed) == "no observed wake"
                                   for s in trace.rows.values()):
            trace.emit("preflight")
            return
    raise SystemExit("No clean suspended window. Test inconclusive.")


def tree(root, nodes):
    result = {}
    pending = [root]
    while pending:
        pid = pending.pop()
        proc = Path("/proc") / str(pid)
        fields = (proc / "stat").read_text().rsplit(")", 1)[1].split()
        key = (pid, fields[19])
        if key in result:
            continue
        ticks = int(fields[11]) + int(fields[12])
        pss = int((proc / "smaps_rollup").read_text().split("Pss:")[1].split()[0])
        matches = 0
        for fd in (proc / "fd").iterdir():
            try:
                target = os.readlink(fd)
                if target in nodes or target.startswith("/dev/nvidia"):
                    matches += 1
            except FileNotFoundError:
                pass
        result[key] = (ticks, pss, matches)
        for task in (proc / "task").iterdir():
            try:
                pending.extend(map(int, (task / "children").read_text().split()))
            except FileNotFoundError:
                pass
    return result


def desktop(binary, seconds, phase):
    with tempfile.TemporaryDirectory(prefix="powerlens-") as tmp:
        env = os.environ.copy()
        for k in ("CONFIG", "DATA", "CACHE", "STATE"):
            env[f"XDG_{k}_HOME"] = str(Path(tmp) / k)
        nodes = {"/dev/dri/" + node.name for d in nvidia() for node in (d / "drm").glob("*")}
        trace = Trace()
        args = [binary, "--record"] if phase == "recorder" else [binary]
        app = subprocess.Popen(args, env=env, stdout=subprocess.DEVNULL)
        try:
            trace.until(trace.start + 13)
            snapshots = []
            times = []
            for i in range(7):
                trace.until(trace.start + 13 + seconds * i / 6)
                if app.poll() is not None:
                    raise RuntimeError("PowerLens exited early")
                times.append(clock())
                snapshots.append(tree(app.pid, nodes))
            first, last = snapshots[0], snapshots[-1]
            if any(s.keys() != first.keys() for s in snapshots):
                raise RuntimeError("process tree changed; repeat the trial")
            ticks = [last[k][0] - first[k][0] for k in first]
            pss = [sum(v[1] for v in s.values()) for s in snapshots]
            elapsed = times[-1] - times[0]
            path = Path(env["XDG_DATA_HOME"]) / "org.powerlens.desktop/history.db"
            db = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
            count, start, end = db.execute("SELECT count(*),min(t),max(t) FROM log").fetchone()
            data = [json.loads(s) for (s,) in db.execute("SELECT data FROM log ORDER BY t")]
            cpu = [row["cpu"] for row in data if row.get("cpu") is not None]
            ac = sorted({v for row in data for k, v in row.items() if k.startswith("AC ")})
            db.close()
            if count < 2:
                raise RuntimeError("missing history")
            trace.emit(phase, elapsed_s=round(elapsed, 4), ticks=ticks,
                       core_pct=round(sum(ticks) / HZ / elapsed * 100, 4),
                       pss_kib=pss, median_mib=round(statistics.median(pss)/1024, 2),
                       last_kib=[v[1] for v in last.values()],
                       nvidia_fds=[sum(v[2] for v in s.values()) for s in snapshots],
                       history_rows=count, history_span_s=end-start, ac=ac,
                       machine_cpu_pct=round(statistics.mean(cpu), 2) if cpu else None)
        finally:
            app.terminate()
            app.wait(timeout=10)


def collector(binary, flag):
    trace = Trace()
    before = resource.getrusage(resource.RUSAGE_CHILDREN)
    output = subprocess.check_output([binary, flag], text=True, timeout=30)
    after = resource.getrusage(resource.RUSAGE_CHILDREN)
    if not output.startswith("30 scans in "):
        raise ValueError("unexpected benchmark output")
    trace.emit(flag, reported=output.strip(), cpu_ms=round(1000 * (
        after.ru_stime + after.ru_utime - before.ru_stime - before.ru_utime), 2))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("binary", type=Path)
    parser.add_argument("--phases", nargs="+", choices=["control","desktop","collector","full","recorder"],
                        default=["control", "desktop", "control"])
    parser.add_argument("--seconds", type=int, default=60)
    parser.add_argument("--wait-suspended", type=int, default=0, metavar="SECONDS",
                        help="wait once for 3 s of continuous NVIDIA suspension before the run")
    args = parser.parse_args()
    if args.wait_suspended and args.wait_suspended < 3:
        parser.error("use at least 3 seconds for preflight")
    if args.seconds < 10:
        parser.error("use at least 10 seconds")
    binary = args.binary.resolve(strict=True)
    print(json.dumps(dict(sha256=hashlib.sha256(binary.read_bytes()).hexdigest(),
                          hz=HZ, kernel=os.uname().release, started=int(time.time()))), flush=True)
    if args.wait_suspended:
        wait_suspended(args.wait_suspended)
    for phase in args.phases:
        if phase == "control":
            trace = Trace()
            trace.until(trace.start + args.seconds)
            trace.emit(phase)
        elif phase in ("desktop", "recorder"):
            desktop(binary, args.seconds, phase)
        else:
            collector(binary, "--benchmark-full" if phase == "full" else "--benchmark")


if __name__ == "__main__":
    main()
