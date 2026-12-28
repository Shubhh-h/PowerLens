import { type Point } from "./compare";

export type HistoryPage = { points: Point[]; more: boolean; before?: number };
export type HistoryResult = { entries: string[]; days: number; more: boolean };
export function mergeHistory(
  previous: HistoryPage,
  result: HistoryResult,
  before?: number,
  after?: number,
): HistoryPage {
  const fresh: Point[] = result.entries.map((s) => JSON.parse(s));
  const append = after !== undefined && previous.before === before;
  const all = append ? [...fresh, ...previous.points] : fresh;
  return {
    points: all.slice(0, 120),
    more: result.more || all.length > 120 || (append && previous.more),
    before,
  };
}
export function historyValue(key: string, raw: number | string | undefined) {
  if (raw == null || raw === "") return "—";
  if (key.endsWith(" online")) return +raw ? "Online" : "Offline";
  const number = +raw;
  if (!Number.isFinite(number)) return String(raw);
  const value = Number(number.toFixed(3));
  if (key === "cpu" || / · (Active share|capacity|Health)$/.test(key))
    return value + "%";
  if (key.endsWith(" · Flow") || key.endsWith("mean")) return value + " W";
  if (key.endsWith("energy_now") || key.endsWith("loss")) return value + " Wh";
  if (key === "brightness") return value + " steps";
  if (key.endsWith("duration")) return value + " s";
  return String(raw);
}
