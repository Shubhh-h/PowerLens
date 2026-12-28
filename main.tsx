import { History } from "./History";
import { diagnose, stale } from "./rules";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Channel, invoke } from "@tauri-apps/api/core";
import "./style.css";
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
const pages = [
  "Overview",
  "Live monitoring",
  "Battery",
  "CPU & GPU",
  "Sleep analysis",
  "Applications",
  "Sensor Doctor",
  "Experiments",
  "History",
  "Settings",
];
const views = [
  "overview",
  "live",
  "battery",
  "compute",
  "sleep",
  "apps",
  "doctor",
  "experiments",
  "history",
  "settings",
];
type Snapshot = {
  time: number;
  rows: Metric[];
  missing: number;
  detailed: boolean;
};
const empty: Snapshot = { time: 0, rows: [], missing: 0, detailed: false };
const patterns = [
  /^System/,
  /./,
  /^(Battery|AC)/,
  /^(CPU|GPU|Thermal)/,
  /^Sleep/,
  /^App/,
  /./,
];
const hints = [
  "System inventory",
  "Current kernel readings",
  "Flows are per pack. Charging rates exclude system load. Runtime assumes a similar workload.",
  "Active share is runtime residency between scans. It does not measure rendering load.",
  "Sleep evidence is limited to observations while PowerLens runs.",
  "CPU shares use total machine capacity. Open handles do not prove activity. Visibility depends on process permissions.",
  "Expand a reading to inspect its source. Missing files may be normal for this driver.",
];
export function display(m?: Metric) {
  if (!m || m.value === null) return m?.status ?? "Unavailable";
  return (
    (m.unit && Number.isFinite(+m.value)
      ? Number((+m.value).toFixed(2))
      : m.value) +
    " " +
    m.unit
  );
}
function App() {
  const [page, go] = useState(0),
    [sample, set] = useState<Snapshot>(empty),
    [error, fail] = useState(""),
    [query, filter] = useState(""),
    [period, change] = useState(Number(localStorage.period || 10)),
    [theme, choose] = useState(localStorage.theme || "system");
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.theme = theme;
  }, [theme]);
  useEffect(() => {
    localStorage.period = period;
    let generation = 0;
    let timer: number;
    function subscribe() {
      clearTimeout(timer);
      const current = ++generation;
      const view = document.hidden ? "hidden" : views[page];
      function expired() {
        if (current !== generation) return;
        set((s) => ({
          ...s,
          rows: s.rows.map((m) => ({
            ...m,
            value: null,
            status: "Stale",
            confidence: "Unknown",
            error: "Sampler overdue.",
          })),
        }));
        fail("Sampler overdue. Reopen PowerLens if this persists.");
      }
      if (view !== "hidden") timer = window.setTimeout(expired, 125000);
      const sink = new Channel<Snapshot>((next) => {
        if (current !== generation) return;
        clearTimeout(timer);
        set(next);
        fail("");
        timer = window.setTimeout(
          expired,
          Math.max(0, next.time * 1000 + 125000 - Date.now()),
        );
      });
      invoke("watch", { view, seconds: period, sink }).catch((e) => {
        if (current === generation) fail(String(e));
      });
    }
    subscribe();
    document.addEventListener("visibilitychange", subscribe);
    return () => {
      generation++;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", subscribe);
    };
  }, [period, page]);
  const { rows, time } = sample;
  const find = (s: string) =>
    rows.find((x) => x.id.endsWith("· " + s) && x.value !== null);
  const subset = rows.filter(
    (m) =>
      patterns[page]?.test(m.id) &&
      (page === 6 || m.value !== null) &&
      m.id.toLowerCase().includes(query.toLowerCase()),
  );
  const packs = rows.filter(
    (m) => m.id.startsWith("Battery") && m.id.endsWith("· Status"),
  );
  return (
    <div className="flex min-h-screen">
      <aside>
        <strong>ϟ PowerLens</strong>
        {pages.map((p, i) => (
          <button
            key={p}
            aria-current={i === page ? "page" : undefined}
            onClick={() => {
              go(i);
              filter("");
              window.scrollTo(0, 0);
            }}
          >
            {p}
          </button>
        ))}
        <footer>Local only · Read-only</footer>
      </aside>
      <main className="flex-1 min-w-0">
        <header className="flex justify-between items-center">
          <h1>{pages[page]}</h1>
          <small>
            {time
              ? "●  " + new Date(time * 1000).toLocaleTimeString()
              : "Reading sensors…"}
          </small>
        </header>
        {error && <p role="alert">{error}</p>}
        {time > 0 && stale(time, Date.now() / 1000) && (
          <p role="alert">Stale · last snapshot expired</p>
        )}
        {page === 0 && (
          <>
            <div className="grid gap-3 grid-cols-2 xl:grid-cols-4">
              {packs.map((pack) => {
                const get = (s: string) =>
                  rows.find((x) => x.id === pack.id.replace(/Status$/, s));
                return (
                  <section key={pack.id}>
                    <small>
                      {pack.id.split(" ·")[0]} / {pack.value ?? "Unknown"}
                    </small>
                    <h2>{display(get("capacity"))}</h2>
                    {get("Flow")?.value
                      ? display(get("Flow")) + " · " + get("Flow")?.status
                      : "Flow unavailable · see Sensor Doctor"}
                  </section>
                );
              })}
              {!packs.length && <section>No battery detected</section>}
              <section>
                <small>Processor load</small>
                <h2>{find("cpu") ? display(find("cpu")) : "Sampling…"}</h2>All
                logical CPUs
              </section>
              {rows
                .filter((x) => x.id.endsWith("· State"))
                .map((m) => (
                  <section key={m.id}>
                    <small>{m.id.split(" ")[1]} graphics</small>
                    <h2>
                      {display(m)
                        .trim()
                        .replace(/^./, (c) => c.toUpperCase())}
                    </h2>
                    {m.id.split(" ")[2]}
                  </section>
                ))}
            </div>
            <p>
              {packs.some((x) => x.value === "Discharging")
                ? "Discharge approximates load only on battery power."
                : "Whole-system consumption is unavailable from charging or idle batteries."}
            </p>
            {rows
              .filter((m) => m.id.endsWith("· Transition"))
              .map((m) => (
                <p key={m.id}>
                  {m.id} · {m.value}
                </p>
              ))}
            {diagnose(rows)
              .slice(0, 4)
              .map((d) => (
                <section key={d.evidence}>
                  <small>
                    {d.severity} · {d.confidence} confidence
                  </small>
                  <h2>{d.title}</h2>
                  {d.evidence}
                  <p>
                    {d.reason} {d.step}
                  </p>
                  <details>
                    <summary>How to verify</summary>
                    {d.verify} {d.limit}
                  </details>
                </section>
              ))}
            <button onClick={() => go(6)}>
              Inspect {sample.missing} missing readings →
            </button>
          </>
        )}
        {page === 9 && (
          <section>
            Theme{" "}
            <select value={theme} onChange={(e) => choose(e.target.value)}>
              {["system", "light", "dark"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>{" "}
            Sampling{" "}
            <select value={period} onChange={(e) => change(+e.target.value)}>
              {[5, 10, 30, 60].map((v) => (
                <option key={v} value={v}>
                  {v} s
                </option>
              ))}
            </select>
          </section>
        )}
        {[4, 7, 8, 9].includes(page) && (
          <History key={page} page={page} time={time} />
        )}
        {page < 7 && (
          <>
            <h3>{hints[page]}</h3>
            {page > 0 && (
              <input
                aria-label="Filter readings"
                placeholder="Filter readings…"
                value={query}
                onChange={(e) => filter(e.target.value)}
              />
            )}
            {[1, 5, 6].includes(page) && !sample.detailed && (
              <p>Collecting process details at the next scan…</p>
            )}
            {!subset.length && <p>No matching readings yet.</p>}
            {subset.map((m, i) => (
              <details key={m.id + i}>
                <summary>
                  <span>{m.id.replace(/^System · /, "")}</span>
                  <b>{display(m)}</b>
                </summary>
                <p>
                  {m.source} · {m.status} · {m.confidence} ·{" "}
                  {new Date(m.time * 1000).toLocaleTimeString()} {m.error}
                </p>
              </details>
            ))}
          </>
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
