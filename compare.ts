export type Point = {
  time: number;
  cpu?: number;
  brightness?: number;
  [k: string]: number | string | undefined;
};
function keys(p: Point, s: string) {
  return Object.keys(p)
    .filter((k) => k.endsWith("· " + s))
    .sort();
}
export function watts(p: Point) {
  const packs = keys(p, "Status");
  if (!packs.length || !packs.every((k) => p[k] === "Discharging")) return;
  const flows = packs.map((k) => Number(p[k.replace(/Status$/, "Flow")]));
  if (flows.every(Number.isFinite)) return flows.reduce((a, b) => a + b, 0);
}
function mean(a: (number | undefined)[]) {
  const xs = a.filter((x) => x !== undefined && Number.isFinite(x)) as number[];
  return xs.length
    ? +(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(3)
    : null;
}
export function summarize(points: Point[]) {
  const first = points[0],
    last = points.at(-1)!;
  const duration = last.time - first.time;
  const signature = (p: Point) =>
    keys(p, "Status")
      .map((k) => k + p[k])
      .join() +
    Object.keys(p)
      .filter((k) => k.startsWith("AC ·"))
      .sort()
      .map((k) => k + p[k])
      .join() +
    keys(p, "State").join();
  const stable = points.every(
    (p, i) =>
      signature(p) === signature(first) &&
      (!i || p.time - points[i - 1].time <= 35),
  );
  let power =
    stable && points.every((p) => watts(p) !== undefined)
      ? mean(points.map(watts))
      : null;
  const energy = keys(first, "energy_now");
  const wh =
    energy.length && energy.length === keys(first, "Status").length
      ? energy.reduce((a, k) => a + Number(first[k]), 0)
      : null;
  const gpu = Object.fromEntries(
    keys(first, "State").map((k) => [
      k,
      mean(
        points
          .slice(1)
          .map((p) => Number(p[k.replace(/State$/, "Active share")])),
      ),
    ]),
  );
  let method = power === null ? "Insufficient flow data" : "Mean flow";
  if (
    power === null &&
    stable &&
    duration >= 60 &&
    wh &&
    keys(first, "Status").every((k) => first[k] === "Discharging")
  ) {
    const loss = wh - energy.reduce((sum, k) => sum + Number(last[k]), 0);
    if (loss > 0) {
      power = +((loss * 3600) / duration).toFixed(3);
      method = "Energy delta";
    }
  }
  return {
    method,
    start: first.time,
    duration,
    samples: points.length,
    stable,
    signature: signature(first),
    power,
    cpu: mean(points.slice(1).map((p) => p.cpu)),
    brightness: points.every((p) => p.brightness === first.brightness)
      ? (first.brightness ?? null)
      : null,
    gpu,
    wh,
  };
}
export type Run = ReturnType<typeof summarize>;
export function compare(a: Run, b: Run) {
  const comparable =
    a.method === b.method &&
    a.stable &&
    b.stable &&
    a.signature === b.signature &&
    a.duration >= 300 &&
    b.duration >= 300 &&
    Math.abs(a.duration - b.duration) <= 30 &&
    a.brightness !== null &&
    a.brightness === b.brightness &&
    a.cpu !== null &&
    b.cpu !== null &&
    Math.abs(a.cpu - b.cpu) <= 5 &&
    a.power !== null &&
    b.power !== null;
  return {
    comparable,
    changeW:
      a.power !== null && b.power !== null
        ? +(b.power - a.power).toFixed(3)
        : null,
    hoursDifference:
      comparable && a.wh && a.power && b.power
        ? +(a.wh / b.power - a.wh / a.power).toFixed(2)
        : null,
    interpretation:
      "Association only. CPU load is a partial workload proxy. Runtime uses baseline energy.",
  };
}
export function report(a: Run, b: Run, format: string) {
  const result = { baseline: a, after: b, ...compare(a, b) };
  if (format === "json") return JSON.stringify(result, null, 2);
  const entries = Object.entries(result);
  if (format === "md")
    return (
      "# PowerLens\n\n" +
      entries.map(([k, v]) => "- " + k + " = " + JSON.stringify(v)).join("\n")
    );
  return (
    "field,value\n" +
    entries
      .map(([k, v]) => k + ',"' + JSON.stringify(v).replaceAll('"', '""') + '"')
      .join("\n")
  );
}
