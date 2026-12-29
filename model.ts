export type Metric = {
  id: string;
  value: string | null;
  unit: string;
  source: string;
  status: string;
  confidence: string;
  time: number;
  error: string | null;
};
export type Snapshot = {
  time: number;
  rows: Metric[];
  signals?: Metric[];
  platform?: "linux" | "macos" | "windows";
  missing: number;
  detailed: boolean;
};
export type Page =
  | "overview"
  | "issues"
  | "live"
  | "battery"
  | "compute"
  | "sleep"
  | "apps"
  | "doctor"
  | "experiments"
  | "history"
  | "settings";
export type Route = {
  page: Page;
  issue?: string;
  term?: string;
  missing?: boolean;
};
export type Navigate = (page: Page, options?: Omit<Route, "page">) => void;

// Keep the always-visible clock a fixed width. Load localized calendar data
// on demand for history and experiments only.
const pad = (n: number) => String(n).padStart(2, "0");
export function timestamp(t: number) {
  const date = new Date(t * 1000);
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(pad)
    .join(":");
}
let formatter: Intl.DateTimeFormat | undefined;
export const dateTime = {
  format(time: number) {
    formatter ??= new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      second: "2-digit",
    });
    return formatter.format(time);
  },
};
