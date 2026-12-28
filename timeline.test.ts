import { expect, test } from "vitest";
import {
  mergePlot,
  unpack,
  gpuIntervals,
  frame,
  spanSeconds,
  nearestIndex,
} from "./timeline";
import type { Snapshot } from "./model";
const prior = unpack({
  time: [1, 11, 21, 31, 41, 501],
  cpu: [null, 0, 23, 105, 12, 2],
  gpu: { NVIDIA: [null, 0, null, 50, 100, 100] },
});
test("history keeps missing data distinct from a suspended interval", () => {
  expect(prior[1].cpu).toBe(0);
  expect(prior[0].cpu).toBeUndefined();
  expect(prior[3].cpu).toBeUndefined();
  expect(gpuIntervals(prior, "NVIDIA")).toEqual([
    { start: 1, end: 11, share: 0 },
    { start: 21, end: 31, share: 50 },
    { start: 31, end: 41, share: 100 },
  ]);
});
test("late history cannot overwrite the current sample", () => {
  const live = frame({
    time: 501,
    rows: [
      { id: "CPU · cpu", value: "12" },
      { id: "GPU NVIDIA 0000:01:00.0 · Active share", value: "0.00" },
    ],
  } as Snapshot);
  expect(mergePlot(prior, [live]).at(-1)).toEqual({
    time: 501,
    cpu: 12,
    gpu: { "GPU NVIDIA 0000:01:00.0": 0 },
  });
  expect(mergePlot(prior, [{ ...live, time: 10 }]).map((p) => p.time)).toEqual([
    1, 10,
  ]);
  expect(mergePlot(prior, [{ ...live, time: 1102 }])).toHaveLength(1);
});

test("short recordings fill the chart by whole minutes and stop at ten", () => {
  expect(spanSeconds([])).toBe(60);
  expect(spanSeconds(prior.slice(0, 5))).toBe(60);
  expect(spanSeconds(prior)).toBe(540);
  expect(spanSeconds([...prior, { time: 700, gpu: {} }])).toBe(600);
});
test("the sample probe snaps to the nearest reading, including both edges", () => {
  expect([-1, 6, 7, 501, 502].map((time) => nearestIndex(prior, time))).toEqual(
    [0, 0, 1, 5, 5],
  );
});
test("live and recorded frames merge once per timestamp and stay bounded", () => {
  const entries = Array.from({ length: 150 }, (_, time) => ({
    time,
    cpu: 0,
    gpu: {},
  }));
  const recent = mergePlot(entries, [
    { time: 148, cpu: 2, gpu: {} },
    { time: 149, cpu: 6, gpu: {} },
  ]);
  expect(recent).toHaveLength(121);
  expect(recent.map((p) => p.time)).toEqual(
    entries.slice(-121).map((p) => p.time),
  );
  expect(recent.slice(-2).map((p) => p.cpu)).toEqual([2, 6]);
});
