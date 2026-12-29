import { expect, test } from "vitest";
import { issuesFor } from "./issues";
import type { Metric, Snapshot } from "./model";
function metric(
  id: string,
  status: string,
  value: string | null,
  unit = "",
): Metric {
  return {
    id,
    status,
    value,
    unit,
    confidence: "Unknown",
    source: "fixture",
    time: 123,
    error: null,
  };
}
const snapshot: Snapshot = { time: 123, rows: [], detailed: false, missing: 0 };
test("storage and driver errors precede access notices, missing capabilities stay in Doctor", () => {
  const result = issuesFor({
    ...snapshot,
    rows: [
      metric("GPU · Runtime power", "Unsupported", null),
      metric("CPU · Package energy", "Permission denied", null),
      metric("Thermal · CPU", "Sensor fault", null, "°C"),
      metric("System · Storage error", "Unavailable", "Disk full"),
    ],
  });
  expect(result.map((x) => x.severity)).toEqual(["Error", "Error", "Review"]);
  expect(result[1].target?.page).toBe("history");
  expect(result[2].target?.missing).toBe(true);
});
test("first read, errors and the Windows provider do not create phantom battery or GPU issues", () => {
  expect(issuesFor(snapshot)).toEqual([]);
  expect(
    issuesFor({
      ...snapshot,
      platform: "windows",
      rows: [metric("GPU · Runtime power", "Unsupported", null)],
    }),
  ).toEqual([]);
  expect(issuesFor(snapshot, "Channel closed")[0].severity).toBe("Error");
});
test("health remains visible across filtered views and temperature evidence is grouped by peak", () => {
  const heat = [
    metric("Thermal · CPU0", "Measured", "93", "°C"),
    metric("Thermal · CPU1", "Measured", "98", "°C"),
  ];
  const health = metric("Battery BAT0 · Health", "Calculated", "75", "%");
  const a = issuesFor({ ...snapshot, rows: [...heat, health] });
  const b = issuesFor({ ...snapshot, rows: [health], signals: heat });
  expect(a).toEqual(b);
  expect(a[0].metrics.map((m) => m.value)).toEqual(["98", "93"]);
  expect(a[1].target?.page).toBe("battery");
});
test("expired values cannot leak into the issue queue", () => {
  const readings = {
    ...snapshot,
    rows: [metric("Thermal · CPU0", "Measured", "100", "°C")],
  };
  const result = issuesFor(readings, "old sample");
  expect(result.map((x) => x.id)).toEqual(["sampler"]);
});
