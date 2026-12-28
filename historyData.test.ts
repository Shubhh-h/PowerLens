import { expect, test } from "vitest";
import { mergeHistory, historyValue } from "./historyData";

const blank = { points: [], more: false };
const rows = (time: number, count: number) => ({
  entries: Array.from({ length: count }, (_, i) =>
    JSON.stringify({ time: time - i }),
  ),
  days: 7,
  more: false,
});
test("history advances by a delta, caps the page and retains the older page link", () => {
  const initial = mergeHistory(blank, rows(120, 120));
  const next = mergeHistory(initial, rows(122, 2), undefined, 120);
  expect(next.points).toHaveLength(120);
  expect(next.points[0].time).toBe(122);
  expect(next.points.at(-1)?.time).toBe(3);
  expect(next.points[2]).toBe(initial.points[0]);
  expect(mergeHistory(next, rows(122, 0), undefined, 122).more).toBe(true);
});
test("older and newest pages replace each other instead of being concatenated", () => {
  const page = mergeHistory(blank, { ...rows(122, 120), more: true });
  const older = mergeHistory(page, rows(2, 2), 3);
  expect(older).toEqual({
    points: [{ time: 2 }, { time: 1 }],
    more: false,
    before: 3,
  });
  expect(mergeHistory(older, { ...rows(122, 120), more: true })).toEqual(page);
});
test("history distinguishes zero from a missing reading and retains units", () => {
  expect(historyValue("cpu", 0)).toBe("0%");
  expect(historyValue("cpu", undefined)).toBe("—");
  expect(historyValue("Battery BAT1 · energy_now", "36.8000")).toBe("36.8 Wh");
  expect(historyValue("Sleep · Session duration", 18)).toBe("18 s");
});
