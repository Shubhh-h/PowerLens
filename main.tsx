import { History } from "./History";
import { stale } from "./rules";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Channel, invoke } from "@tauri-apps/api/core";
import {
  Activity,
  Battery,
  Cpu,
  Moon,
  LayoutDashboard,
  PanelsTopLeft,
  Stethoscope,
  FlaskConical,
  History as HistoryIcon,
  Settings,
  ShieldCheck,
  Timer,
  Sun,
  Monitor,
  ChevronDown,
} from "lucide-react";
import { Overview } from "./Overview";
import { Readings } from "./Readings";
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
export type Snapshot = {
  time: number;
  rows: Metric[];
  missing: number;
  detailed: boolean;
};
const empty: Snapshot = { time: 0, rows: [], missing: 0, detailed: false };
const icons = [
  LayoutDashboard,
  Activity,
  Battery,
  Cpu,
  Moon,
  PanelsTopLeft,
  Stethoscope,
  FlaskConical,
  HistoryIcon,
  Settings,
];
const themes = { system: Monitor, light: Sun, dark: Moon };
function Interval({
  period,
  change,
}: {
  period: number;
  change: (seconds: number) => void;
}) {
  return (
    <label className="interval" title="Sampling interval">
      <Timer size={16} />
      <select
        aria-label="Sampling interval"
        value={period}
        onChange={(e) => change(+e.target.value)}
      >
        {[5, 10, 30, 60].map((v) => (
          <option key={v} value={v}>
            {v} s
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  );
}
function App() {
  const [page, go] = useState(0),
    [sample, set] = useState<Snapshot>(empty),
    [error, fail] = useState(""),
    [missingOnly, setMissing] = useState(false),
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
  const { time } = sample;
  const expired = !!time && stale(time, Date.now() / 1000);
  function navigate(next: number, missing = false) {
    if (page !== next) {
      set(empty);
      fail("");
      go(next);
    }
    setMissing(missing);
    window.scrollTo(0, 0);
  }
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <svg
            width="31"
            height="31"
            viewBox="0 0 32 32"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="14"
              cy="14"
              r="11"
              stroke="currentColor"
              strokeWidth="2.7"
            />
            <path
              d="m22 22 7 7"
              stroke="currentColor"
              strokeWidth="3.6"
              strokeLinecap="round"
            />
            <path
              d="M15.8 5.6 8.3 15h5.1l-1 7.5 7.4-10.3h-5z"
              fill="currentColor"
            />
          </svg>
          <span>PowerLens</span>
        </div>
        <nav aria-label="Main">
          {pages.map((label, i) => {
            const Icon = icons[i];
            return (
              <button
                key={label}
                aria-label={label}
                title={label}
                aria-current={i === page ? "page" : undefined}
                onClick={() => navigate(i)}
              >
                <Icon size={18} />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
        <footer title="Local only · Read-only">
          <ShieldCheck size={16} />
          <span>Local only · Read-only</span>
        </footer>
      </aside>
      <main>
        <header>
          <h1>{pages[page]}</h1>
          <div className="tools">
            <span className="live">
              {error || expired ? (
                "Paused"
              ) : time ? (
                <>
                  <i className="dot" />
                  Live
                  <span className="clock">
                    {new Date(time * 1000).toLocaleTimeString()}
                  </span>
                </>
              ) : (
                "Reading sensors…"
              )}
            </span>
            {page !== 9 && <Interval period={period} change={change} />}
          </div>
        </header>
        {(error || expired) && (
          <p role="alert">{error || "Stale · last snapshot expired"}</p>
        )}
        {page === 0 && !!time && (
          <Overview sample={sample} navigate={navigate} />
        )}
        {page === 9 && (
          <section className="settings">
            <div className="setting">
              <h2>Theme</h2>
              <div className="switch" role="group" aria-label="Theme">
                {Object.entries(themes).map(([name, Icon]) => (
                  <button
                    key={name}
                    aria-pressed={theme === name}
                    onClick={() => choose(name)}
                  >
                    <Icon size={16} />
                    {name}
                  </button>
                ))}
              </div>
            </div>
            <div className="setting">
              <h2>Sampling interval</h2>
              <Interval period={period} change={change} />
            </div>
          </section>
        )}
        {[4, 7, 8, 9].includes(page) && (
          <History key={"history-" + page} page={page} time={time} />
        )}
        {page < 7 && !!time && (
          <Readings
            key={"readings-" + page}
            page={page}
            sample={sample}
            missingOnly={missingOnly}
            setMissing={setMissing}
          />
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
