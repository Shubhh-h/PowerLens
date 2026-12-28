import { ArrowLeft, ArrowRight, ChevronRight, Moon } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { memo, useEffect, useRef, useState } from "react";
import { Chart } from "./Chart";
import { Experiments } from "./Experiments";
import { type Point, watts } from "./compare";
import {
  type HistoryPage,
  type HistoryResult,
  mergeHistory,
  historyValue,
} from "./historyData";
import { type Page, type Snapshot, dateTime } from "./model";

export function History({
  sample,
  page,
  period,
}: {
  sample: Snapshot;
  page: Page;
  period: number;
}) {
  if (page === "settings") return <Retention />;
  if (page === "experiments")
    return <Experiments sample={sample} period={period} />;
  return <Log time={sample.time} sleep={page === "sleep"} />;
}

function Retention() {
  const [days, retain] = useState<number>();
  const [pending, busy] = useState(false);
  const [error, fail] = useState("");
  async function load(value?: number) {
    busy(true);
    fail("");
    try {
      const r = await invoke<HistoryResult>("history", {
        days: value,
        settingsOnly: true,
      });
      retain(r.days);
    } catch (e) {
      fail(String(e));
    } finally {
      busy(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  return (
    <section>
      <div className="setting">
        <div>
          <h2>History retention</h2>
          <p>
            Up to 60,000 samples. Cleanup runs at the next scan. Experiment
            summaries are kept separately.
          </p>
        </div>
        {days ? (
          <select
            disabled={pending}
            aria-label="History retention"
            value={days}
            onChange={(e) => load(+e.target.value)}
          >
            {[1, 3, 7, 30].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "day" : "days"}
              </option>
            ))}
          </select>
        ) : pending ? (
          <small>Loading…</small>
        ) : (
          <button onClick={() => load()}>Retry</button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

const LogRow = memo(function LogRow({
  point: p,
  expanded,
  expand,
  sleep,
}: {
  point: Point;
  expanded: boolean;
  expand: (time?: number) => void;
  sleep: boolean;
}) {
  const power = watts(p);
  const duration = p["Sleep · Session duration"];
  return (
    <details open={expanded}>
      <summary
        onClick={(event) => {
          event.preventDefault();
          expand(expanded ? undefined : p.time);
        }}
      >
        <span>{dateTime.format(p.time * 1000)}</span>
        <b>
          {sleep
            ? historyValue("duration", duration)
            : power == null
              ? "—"
              : power.toFixed(2) + " W"}
        </b>
        <b>{p.cpu == null ? "—" : +p.cpu.toFixed(2) + "%"}</b>
        <ChevronRight size={15} />
      </summary>
      {expanded && (
        <div className="detail event">
          {Object.entries(p)
            .filter(([k]) => k !== "time")
            .map(([k, v]) => (
              <div className="key-value" key={k}>
                <span>
                  {k === "brightness"
                    ? "Brightness"
                    : k === "cpu"
                      ? "Processor load"
                      : k}
                </span>
                <b>{historyValue(k, v)}</b>
              </div>
            ))}
        </div>
      )}
    </details>
  );
});

function Log({ time, sleep }: { time: number; sleep: boolean }) {
  const [stack, page] = useState<number[]>([]);
  const before = stack.at(-1);
  const [expanded, expand] = useState<number>();
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const [data, set] = useState<HistoryPage>();
  const last = useRef<HistoryPage | undefined>(undefined);
  const tick = before ? 0 : time;
  useEffect(() => {
    let active = true;
    const current = last.current ?? { points: [], more: false };
    const latest = current.points[0]?.time;
    const after =
      before === undefined &&
      current.before === undefined &&
      latest &&
      latest <= tick
        ? latest
        : undefined;
    invoke<HistoryResult>("history", { before, after, settingsOnly: false })
      .then((result) => {
        if (!active) return;
        const next = mergeHistory(current, result, before, after);
        last.current = next;
        set(next);
        fail("");
      })
      .catch((e) => {
        if (active) fail(String(e));
      });
    return () => {
      active = false;
    };
  }, [tick, before, attempt]);
  const ready = data && data.before === before;
  const points = ready ? data.points : [];
  const list = sleep
    ? points.filter((x) =>
        Object.keys(x).some((k) => k.startsWith("Sleep · Session")),
      )
    : points;
  function jump(next: number[]) {
    page(next);
    expand(undefined);
    window.scrollTo(0, 0);
  }
  return (
    <>
      {error && (
        <div role="alert" className="notice">
          {error}
          <button onClick={() => retry((n) => n + 1)}>Retry</button>
        </div>
      )}
      {sleep ? <h2>Recorded sleep intervals</h2> : <Chart points={points} />}
      <div className="pager">
        <small role="status">
          {!ready
            ? "Loading history…"
            : list.length +
              " " +
              (sleep ? "interval" : "sample") +
              (list.length === 1 ? "" : "s") +
              " · Newest first"}
        </small>
        <div>
          <button disabled={!before} onClick={() => jump([])}>
            Latest
          </button>
          {stack.length > 1 && (
            <button onClick={() => jump(stack.slice(0, -1))}>
              <ArrowLeft size={14} />
              Newer
            </button>
          )}
          <button
            disabled={!ready || !data.more || !points.length}
            onClick={() => jump([...stack, points.at(-1)!.time])}
          >
            Older samples
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
      {!list.length && ready && (
        <div className="empty">
          {sleep && <Moon size={22} />}
          <div>
            <h2>
              {sleep
                ? "No sleep intervals on this page"
                : "No samples on this page"}
            </h2>
            <p>
              {sleep
                ? "Keep PowerLens running when you suspend. The next scan after wake records the interval."
                : before
                  ? "Return to the latest samples."
                  : "New readings appear here after the next scan."}
            </p>
          </div>
        </div>
      )}
      {!!list.length && (
        <div className="log">
          <div className="columns">
            <span>{sleep ? "Wake time" : "Sample time"}</span>
            <span>{sleep ? "Duration" : "Discharge"}</span>
            <span>CPU</span>
          </div>
          {list.map((p) => (
            <LogRow
              key={p.time}
              point={p}
              expanded={expanded === p.time}
              expand={expand}
              sleep={sleep}
            />
          ))}
        </div>
      )}
    </>
  );
}
