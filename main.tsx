import {
  lazy,
  Suspense,
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  useMemo,
} from "react";
import { createRoot } from "react-dom/client";
import { Channel, invoke } from "@tauri-apps/api/core";
import {
  Activity,
  Battery,
  Cpu,
  Moon,
  LayoutDashboard,
  CircleAlert,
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
  Menu,
  X,
  ArrowLeft,
  RefreshCw,
} from "lucide-react";
import mark from "./src-tauri/icons/mark.svg";
import { issuesFor } from "./issues";
import { Issues } from "./IssuesPanel";
import { Overview } from "./Overview";
import { Readings } from "./Readings";
import { stale } from "./rules";
import {
  timestamp,
  type Page,
  type Route,
  type Snapshot,
  type Navigate,
} from "./model";
import "./style.css";

const History = lazy(() =>
  import("./History").then((m) => ({ default: m.History })),
);

const screens = {
  overview: ["Overview", LayoutDashboard],
  issues: ["Issues", CircleAlert],
  live: ["Live monitoring", Activity],
  battery: ["Battery", Battery],
  compute: ["CPU & GPU", Cpu],
  sleep: ["Sleep analysis", Moon],
  apps: ["Applications", PanelsTopLeft],
  doctor: ["Sensor Doctor", Stethoscope],
  experiments: ["Experiments", FlaskConical],
  history: ["History", HistoryIcon],
  settings: ["Settings", Settings],
} as const;
const themes = { system: Monitor, light: Sun, dark: Moon };
const periods = [5, 10, 30, 60];

const Sidebar = memo(function Sidebar({
  page,
  navigate,
  issueCount,
  hasErrors,
}: {
  page: Page;
  issueCount: number;
  hasErrors: boolean;
  navigate: Navigate;
}) {
  const [open, toggle] = useState(false);
  const menu = useRef<HTMLButtonElement>(null);
  return (
    <aside
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          toggle(false);
          menu.current?.focus();
        }
      }}
    >
      <div className="brand">
        <img width="31" height="31" src={mark} alt="" />
        <span>PowerLens</span>
        {page !== "issues" && (
          <button
            className="quick-issues"
            aria-label="Open issues"
            onClick={() => {
              toggle(false);
              navigate("issues", {});
            }}
          >
            <CircleAlert size={16} /> Issues
            {issueCount > 0 && (
              <b className={hasErrors ? "error-ink" : "warm"}>{issueCount}</b>
            )}
          </button>
        )}
        <button
          ref={menu}
          className="menu"
          aria-label="Navigation"
          aria-controls="pages"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          {open ? <X /> : <Menu />}
        </button>
      </div>
      <nav aria-label="Main" id="pages" className={open ? "expanded" : ""}>
        {(Object.keys(screens) as Page[]).map((key) => {
          const [name, Icon] = screens[key];
          return (
            <button
              key={key}
              className={"nav-" + key}
              onClick={() => {
                navigate(key);
                toggle(false);
              }}
              aria-label={name}
              aria-current={page === key ? "page" : undefined}
              title={key === "issues" ? "Issues (" + issueCount + ")" : name}
            >
              <Icon size={18} />
              <span>{name}</span>
              {key === "issues" && issueCount > 0 && (
                <b className={hasErrors ? "error-count" : "review-count"}>
                  {issueCount}
                </b>
              )}
            </button>
          );
        })}
      </nav>
      <footer title="Read-only">
        <ShieldCheck size={16} />
        <span>Read-only</span>
      </footer>
    </aside>
  );
});

const Interval = memo(function Interval({
  period,
  change,
}: {
  period: number;
  change: (period: number) => void;
}) {
  return (
    <label className="interval" title="Sampling interval">
      <Timer size={16} />
      <select
        aria-label="Sampling interval"
        value={period}
        onChange={(e) => change(+e.target.value)}
      >
        {periods.map((v) => (
          <option key={v} value={v}>
            {v} s
          </option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  );
});

const empty: Snapshot = { time: 0, rows: [], missing: 0, detailed: false };
function useSamples(page: Page, period: number) {
  const [sample, set] = useState(empty);
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let generation = 0;
    let timer: number;
    function subscribe() {
      clearTimeout(timer);
      const current = ++generation;
      const view = document.hidden ? "hidden" : page;
      function expired() {
        if (current !== generation) return;
        fail("The last reading expired. Reconnect to the sampler.");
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
        if (current === generation) {
          clearTimeout(timer);
          fail(String(e));
        }
      });
    }
    subscribe();
    document.addEventListener("visibilitychange", subscribe);
    return () => {
      generation++;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", subscribe);
    };
  }, [period, page, attempt]);
  return {
    sample,
    error,
    reset: useCallback(() => {
      set(empty);
      fail("");
    }, []),
    reconnect: () => {
      fail("");
      set(empty);
      retry((n) => n + 1);
    },
  };
}

const pagesWithHistory = ["history", "experiments", "settings", "sleep"];
const mainPages = [
  "live",
  "battery",
  "compute",
  "apps",
  "doctor",
  "sleep",
  "overview",
];
function App() {
  const [route, go] = useState<Route>({ page: "overview" });
  const { page, term, missing, issue } = route;
  const [period, change] = useState(() =>
    periods.includes(+localStorage.period) ? +localStorage.period : 10,
  );
  const [theme, choose] = useState(() =>
    Object.hasOwn(themes, localStorage.theme) ? localStorage.theme : "dark",
  );
  const heading = useRef<HTMLHeadingElement>(null);
  const [trail, setTrail] = useState<Route[]>([]);
  const back = trail.at(-1);
  const { sample, error, reset, reconnect } = useSamples(page, period);
  const { time } = sample;
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.theme = theme;
  }, [theme]);
  useEffect(() => {
    localStorage.period = period;
  }, [period]);
  const navigate = useCallback<Navigate>(
    (next, options) => {
      if (next !== page) reset();
      go({ page: next, ...options });
      setTrail((prev) =>
        options && page !== next ? [...prev.slice(-2), route] : [],
      );
      window.scrollTo(0, 0);
      heading.current?.focus({ preventScroll: true });
    },
    [route, page, reset],
  );
  const alert =
    error ||
    (time && stale(time, Date.now() / 1000)
      ? "The last reading expired. Reconnect to the sampler."
      : "");
  const issues = useMemo(() => issuesFor(sample, alert), [sample, alert]);
  const label = screens[page][0];
  return (
    <div className="shell">
      <Sidebar
        page={page}
        navigate={navigate}
        issueCount={issues.length}
        hasErrors={issues[0]?.severity === "Error"}
      />
      <main>
        <header>
          <div className="page-title">
            {back && (
              <button
                className="back"
                title={"Back to " + screens[back.page][0]}
                aria-label={"Back to " + screens[back.page][0]}
                onClick={() => {
                  setTrail((prev) => prev.slice(0, -1));
                  reset();
                  go(back);
                  window.scrollTo(0, 0);
                  heading.current?.focus({ preventScroll: true });
                }}
              >
                <ArrowLeft size={19} />
              </button>
            )}
            <h1 className="ts-title" ref={heading} tabIndex={-1}>
              {label}
            </h1>
          </div>
          <div className="tools">
            <span className="live">
              {alert ? (
                "Paused"
              ) : time ? (
                <>
                  <i className="dot" />
                  Live
                  <time
                    className="clock"
                    dateTime={new Date(time * 1000).toISOString()}
                  >
                    {timestamp(time)}
                  </time>
                </>
              ) : (
                "Reading sensors…"
              )}
            </span>
            {page !== "settings" && <Interval {...{ period, change }} />}
          </div>
        </header>
        {alert && page !== "issues" && (
          <div className="notice" role="alert">
            <span>{alert}</span>
            <button onClick={reconnect}>
              <RefreshCw size={15} />
              Retry
            </button>
          </div>
        )}
        {page === "overview" && !alert && !!time && (
          <Overview sample={sample} navigate={navigate} issues={issues} />
        )}
        {page === "issues" && (!!time || !!alert) && (
          <Issues
            {...{ issues, navigate, reconnect }}
            initialId={issue}
            missing={sample.missing}
          />
        )}
        {page === "settings" && (
          <section className="settings">
            <div className="setting">
              <div>
                <h2>Appearance</h2>
                <p>System follows your desktop theme.</p>
              </div>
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
              <div>
                <h2>Sampling interval</h2>
                <p>Hidden windows sample once a minute.</p>
              </div>
              <Interval {...{ period, change }} />
            </div>
          </section>
        )}
        {pagesWithHistory.includes(page) && (
          <Suspense fallback={<p role="status">Opening {label}…</p>}>
            <History
              key={page}
              page={page}
              sample={alert ? empty : sample}
              period={period}
            />
          </Suspense>
        )}
        {mainPages.includes(page) && !alert && !!time && (
          <Readings
            key={"readings-" + page}
            page={page}
            sample={sample}
            initialTerm={term}
            initialMissing={missing}
          />
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
