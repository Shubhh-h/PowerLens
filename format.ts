import type { Metric } from "./model";
const labels: Record<string, string> = {
  cpu: "Total load",
  capacity: "Charge level",
  model_name: "Model",
  cycle_count: "Cycle count",
  energy_full: "Full charge",
  energy_full_design: "Design capacity",
  energy_now: "Stored energy",
  voltage_now: "Voltage",
  current_now: "Current",
  power_now: "Power",
  runtime_status: "Runtime status",
  scaling_governor: "Scaling governor",
  scaling_driver: "Scaling driver",
  energy_performance_preference: "Energy performance preference",
  "package throttle count": "Package throttle count",
  manufacturer: "Manufacturer",
  technology: "Technology",
  wakeup: "Wakeup",
  control: "Power control",
  "power-profiles-": "Power profiles daemon",
};
export function label(id: string) {
  const name = id.split(" · ").slice(1).join(" · ") || id;
  return Object.hasOwn(labels, name)
    ? labels[name]
    : name.replace(/^cpu(\d+)$/, "Logical CPU $1");
}
export function display(m?: Metric) {
  if (m?.value == null) return m?.status ?? "Unavailable";
  if (
    m.id.endsWith(" · Remaining") &&
    m.unit === "h" &&
    Number.isFinite(+m.value) &&
    +m.value >= 0
  ) {
    const mins = Math.round(+m.value * 60);
    if (!mins) return "<1 min";
    const hours = Math.floor(mins / 60);
    return [hours && hours + " h", mins % 60 && (mins % 60) + " min"]
      .filter(Boolean)
      .join(" ");
  }
  if (m.id === "System · Memory" && /^\d+\s+kB$/.test(m.value))
    return (parseInt(m.value, 10) / 1048576).toFixed(2) + " GiB";
  if (
    m.id.endsWith(" online") &&
    ["0", "1", "0.0000", "1.0000"].includes(m.value)
  )
    return Number(m.value) ? "Online" : "Offline";
  const value =
    (m.unit || m.id.endsWith("throttle count")) && Number.isFinite(+m.value)
      ? Number((+m.value).toFixed(2))
      : m.value;
  return String(value) + (m.unit ? (m.unit === "%" ? "" : " ") + m.unit : "");
}

// Keep the most recent observation for each timestamp. A missing sample
// or a gap longer than the slowest sampling interval breaks the line.
export function cpuSegments(
  points: { time: number; cpu?: number }[],
  now: number,
) {
  const unique = new Map<number, number | undefined>();
  for (const { time, cpu } of points)
    if (time >= now - 600 && time <= now) unique.set(time, cpu);
  const segments: { time: number; cpu: number }[][] = [];
  let previous = -Infinity;
  for (const [time, cpu] of [...unique].sort(([a], [b]) => a - b)) {
    if (cpu == null || !Number.isFinite(cpu) || cpu < 0 || cpu > 100) {
      previous = -Infinity;
      continue;
    }
    if (time - previous > 65) segments.push([]);
    segments.at(-1)!.push({ time, cpu });
    previous = time;
  }
  return segments;
}
