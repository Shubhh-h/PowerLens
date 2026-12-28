import { expect, test } from "vitest";
import { diagnose, stale } from "./rules";
import type { Metric } from "./model";
test("no finding for missing sensors or suspended GPU", () =>
  expect(
    diagnose([
      { id: "GPU NVIDIA · State", value: "suspended" },
      { id: "Battery · Health", value: null },
    ] as Metric[]),
  ).toEqual([]));
test("capacity evidence", () =>
  expect(
    diagnose([{ id: "Battery · Health", value: "70" }] as Metric[])[0].limit,
  ).toContain("calibration"));
test("expired", () => expect(stale(100, 230)).toBe(true));
import { summarize, compare, report } from "./compare";
test("paired discharge and export", () => {
  const run = summarize(
    Array.from({ length: 31 }, (_, i) => ({
      time: i * 10,
      cpu: 4,
      brightness: 10,
      "Battery A · Status": "Discharging",
      "Battery A · Flow": 10,
      "Battery A · energy_now": 40,
    })),
  );
  expect(compare(run, { ...run, power: 8 }).hoursDifference).toBe(1);
  expect(compare(run, { ...run, brightness: 9 }).comparable).toBe(false);
  for (const f of ["csv", "md", "json"])
    expect(report(run, run, f)).toContain("baseline");
});
test("display residency alone is expected", () => {
  const gpu = [
    { id: "GPU A · State", value: "active" },
    { id: "GPU B · State", value: "suspended" },
    { id: "GPU A · Active share", value: "100" },
  ] as Metric[];
  expect(diagnose(gpu)).toHaveLength(1);
  expect(
    diagnose([
      ...gpu,
      { id: "GPU A · Output card1-eDP-1", value: "enabled" } as Metric,
    ]),
  ).toHaveLength(0);
});
