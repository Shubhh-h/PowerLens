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
  missing: number;
  detailed: boolean;
};
export type Page =
  | "overview"
  | "live"
  | "battery"
  | "compute"
  | "sleep"
  | "apps"
  | "doctor"
  | "experiments"
  | "history"
  | "settings";
export type Route = { page: Page; term?: string; missing?: boolean };
export type Navigate = (page: Page, options?: Omit<Route, "page">) => void;

export const clock = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});
export const dateTime = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  second: "2-digit",
});
export const timestamp = (t: number) => clock.format(t * 1000);
