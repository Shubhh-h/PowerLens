import { expect, test } from "vitest";
import { cpuSegments, display, label } from "./format";
import type { Metric } from "./model";

test("trend uses the last ten minutes, with live samples taking precedence", () => {
  expect(
    cpuSegments(
      [
        { time: 1, cpu: 45 },
        { time: 5, cpu: 50 },
        { time: 65, cpu: 22 },
        { time: 5, cpu: 0 },
        { time: 606, cpu: 2 },
      ],
      605,
    ),
  ).toEqual([
    [
      { time: 5, cpu: 0 },
      { time: 65, cpu: 22 },
    ],
  ]);
});
test("trend leaves gaps for missing values and interruptions", () => {
  expect(
    cpuSegments(
      [
        { time: 1, cpu: 1 },
        { time: 11 },
        { time: 21, cpu: 2 },
        { time: 121, cpu: 3 },
      ],
      121,
    ),
  ).toEqual([
    [{ time: 1, cpu: 1 }],
    [{ time: 21, cpu: 2 }],
    [{ time: 121, cpu: 3 }],
  ]);
});
test("missing data and measured zero stay distinct", () => {
  const metric = {
    id: "CPU · cpu0",
    unit: "%",
    value: "0.0000",
    status: "Unsupported",
  } as Metric;
  expect(label(metric.id)).toBe("Logical CPU 0");
  expect(display(metric)).toBe("0%");
  expect(display({ ...metric, value: null })).toBe("Unsupported");
});

test("Linux memory totals use GiB and leave unexpected formats intact", () => {
  const m = { id: "System · Memory", value: "15728640 kB" } as Metric;
  expect(display(m)).toBe("15.00 GiB");
  expect(display({ ...m, value: "restricted" })).toBe("restricted");
});

test("battery estimates use whole minutes and carry to the next hour", () => {
  const m = { id: "BAT0 · Remaining", value: "0.5900", unit: "h" } as Metric;
  expect(display(m)).toBe("35 min");
  expect(display({ ...m, value: "0.004" })).toBe("<1 min");
  expect(display({ ...m, value: "1.9999" })).toBe("2 h");
  expect(display({ ...m, value: "2.25" })).toBe("2 h 15 min");
});
