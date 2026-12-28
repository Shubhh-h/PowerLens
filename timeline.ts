import type { Snapshot } from "./model";
export type Plot = {
  time: number[];
  cpu: (number | null)[];
  gpu: Record<string, (number | null)[]>;
};
export type Frame = { time: number; cpu?: number; gpu: Record<string, number> };
const percentage = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 100;

export function unpack(plot: Plot): Frame[] {
  const devices = Object.entries(plot.gpu);
  return plot.time.map((time, i) => {
    const cpu = plot.cpu[i],
      gpu: Record<string, number> = {};
    for (const [name, values] of devices) {
      const value = values[i];
      if (percentage(value)) gpu[name] = value;
    }
    return { time, cpu: percentage(cpu) ? cpu : undefined, gpu };
  });
}
export function frame({ time, rows }: Snapshot): Frame {
  const out: Frame = { time, gpu: {} };
  for (const m of rows) {
    if (m.value == null || m.value.trim() === "") continue;
    const v = +m.value;
    if (!percentage(v)) continue;
    if (m.id === "CPU · cpu") out.cpu = v;
    else if (m.id.startsWith("GPU ") && m.id.endsWith(" · Active share"))
      out.gpu[m.id.split(" · ")[0]] = v;
  }
  return out;
}

// Both inputs are chronological. Live readings win if storage responds late.
export function mergePlot(history: Frame[], live: Frame[]) {
  const end = live.at(-1)?.time ?? history.at(-1)?.time ?? 0;
  if (live.length === 1) {
    return [
      ...history.filter((p) => p.time >= end - 600 && p.time < end),
      live[0],
    ].slice(-121);
  }
  const merged = new Map<number, Frame>();
  for (const p of [...history, ...live])
    if (p.time >= end - 600 && p.time <= end) merged.set(p.time, p);
  return [...merged.values()].sort((a, b) => a.time - b.time).slice(-121);
}

// A share describes an interval ending at the sample. Never color time before
// the first sample or across a restart, an unavailable reading or a long gap.
export function gpuIntervals(frames: Frame[], name: string) {
  const spans: { start: number; end: number; share: number }[] = [];
  for (let i = 1; i < frames.length; i++) {
    const start = frames[i - 1].time,
      end = frames[i].time,
      share = frames[i].gpu[name];
    if (end > start && end - start <= 65 && percentage(share))
      spans.push({ start, end, share });
  }
  return spans;
}

// Use an entire minute for the first few scans and grow the window until
// the previous ten minutes fit. Labels and the GPU bands use the same span.
export function spanSeconds(frames: Frame[]) {
  const elapsed = (frames.at(-1)?.time ?? 0) - (frames[0]?.time ?? 0);
  return Math.min(600, Math.max(60, Math.ceil(elapsed / 60) * 60));
}
export function nearestIndex(points: { time: number }[], time: number) {
  let lo = 0,
    hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (points[mid].time < time) lo = mid + 1;
    else hi = mid;
  }
  return lo > 0 && time - points[lo - 1].time <= points[lo].time - time
    ? lo - 1
    : lo;
}
