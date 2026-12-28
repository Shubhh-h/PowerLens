import { CircleDot, Square, Download } from "lucide-react";
import { invoke } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { compare, report, summarize, type Point, type Run } from "./compare";
import { display } from "./format";
import { type Snapshot, dateTime } from "./model";
import type { HistoryResult } from "./historyData";

const metric = (v: number | null | undefined, unit: string) =>
  v == null ? "—" : Number(v.toFixed(2)) + unit;
function Comparison({ a, b }: { a: Run; b?: Run }) {
  const [saved, show] = useState("");
  const [pending, busy] = useState(false);
  const [error, fail] = useState("");
  const result = b && compare(a, b);
  const fields = [
    [
      "Time",
      dateTime.format(a.start * 1000),
      b && dateTime.format(b.start * 1000),
    ],
    ["Duration", a.duration + " s", b && b.duration + " s"],
    ["Method", a.method, b?.method],
    ["Discharge", metric(a.power, " W"), metric(b?.power, " W")],
    ["CPU", metric(a.cpu, "%"), metric(b?.cpu, "%")],
    ...[...new Set([...Object.keys(a.gpu), ...Object.keys(b?.gpu ?? {})])].map(
      (k) => [
        k.replace("State", "active"),
        metric(a.gpu[k], "%"),
        metric(b?.gpu[k], "%"),
      ],
    ),
  ];
  async function save(format: string) {
    if (!b || pending) return;
    busy(true);
    show("");
    fail("");
    try {
      show(
        await invoke<string>("export_report", {
          content: report(a, b, format),
          format,
        }),
      );
    } catch (e) {
      fail(String(e));
    } finally {
      busy(false);
    }
  }
  return (
    <div className="group results">
      <h2>{b ? "Run comparison" : "Baseline recorded"}</h2>
      <table>
        <thead>
          <tr>
            <th>Reading</th>
            <th>Baseline</th>
            {b && <th>After</th>}
          </tr>
        </thead>
        <tbody>
          {fields.map(([label, first, after]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{first}</td>
              {b && <td>{after}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {result && (
        <>
          <p>
            {result.comparable
              ? "Matched by basic checks."
              : "Weak comparison. Check charging, duration, sampling gaps, brightness and workload."}{" "}
            Discharge change {metric(result.changeW, " W")} · Estimated runtime
            change {metric(result.hoursDifference, " h")}.{" "}
            {result.interpretation}
          </p>
          <div className="exports">
            {["md", "csv", "json"].map((f) => (
              <button key={f} disabled={pending} onClick={() => save(f)}>
                <Download size={15} />
                Save .{f}
              </button>
            ))}
          </div>
          {saved && (
            <p role="status">
              Saved to <code>{saved}</code>
            </p>
          )}
          {error && <p role="alert">Could not save the report. {error}</p>}
        </>
      )}
    </div>
  );
}
function storedRuns(): Run[] {
  const saved = JSON.parse(localStorage.runs || "[]");
  if (
    !Array.isArray(saved) ||
    saved.some((r) => !r || !Number.isFinite(r.start) || !r.gpu)
  )
    throw new Error("Unreadable experiment history.");
  return saved;
}
function Conditions({
  rows,
  time,
  period,
}: {
  rows: Snapshot["rows"];
  time: number;
  period: number;
}) {
  if (!time) return null;
  const packs = rows.filter(
    (m) => m.id.startsWith("Battery ") && m.id.endsWith("· Status"),
  );
  const discharging =
    packs.length > 0 && packs.every((m) => m.value === "Discharging");
  const rate = rows.find((m) => m.id === "CPU · cpu");
  const brightness = rows.find((m) => m.id === "Display · Brightness");
  const checks = [
    [
      "Battery",
      packs.length
        ? packs.map((m) => m.id.split(" ")[1] + " · " + display(m)).join(", ")
        : "No battery detected",
      discharging ? "Keep unplugged" : "Discharge rate unavailable",
    ],
    [
      "Processor load",
      rate ? display(rate) : "Waiting for samples",
      "Match within 5 percentage points",
    ],
    ["Brightness", display(brightness), "Keep the same setting for both runs"],
    [
      "Sampling interval",
      period + " s",
      period > 30
        ? "Choose 5–30 seconds for comparison"
        : "Keep the interval steady",
    ],
  ];
  return (
    <div className="group conditions">
      <h2>Current conditions</h2>
      {checks.map(([name, value, advice], i) => (
        <div key={name} className="condition">
          <span>{name}</span>
          <b
            className={
              (!i && !discharging) || (i === 3 && period > 30) ? "warm" : ""
            }
          >
            {value}
          </b>
          <small>{advice}</small>
        </div>
      ))}
    </div>
  );
}
export function Experiments({
  sample,
  period,
}: {
  sample: Snapshot;
  period: number;
}) {
  const { time } = sample;
  const [error, fail] = useState("");
  const [runs, save] = useState<Run[] | null>(() => {
    try {
      return storedRuns();
    } catch {
      return null;
    }
  });
  const [start, begin] = useState(() => +localStorage.start || 0);
  const [confirm, ask] = useState(false);
  const [retry, again] = useState(0);
  const ready = !!start && time >= start + 300;
  useEffect(() => {
    if (!ready || !runs) return;
    let live = true;
    invoke<HistoryResult>("history", { settingsOnly: false, after: start - 1 })
      .then(({ entries }) => {
        if (!live) return;
        const available: Point[] = entries.map((s) => JSON.parse(s)).reverse();
        if (!available.length || available[0].time - start > 65) {
          localStorage.start = "0";
          begin(0);
          fail("Recording interrupted. Start a fresh run.");
          return;
        }
        const end = available.findIndex(
          (p) => p.time - available[0].time >= 300,
        );
        if (end < 0) return;
        const run = summarize(available.slice(0, end + 1));
        // Evict a whole pair so an after-run cannot be paired with another baseline.
        const next = [run, ...runs].slice(0, runs.length >= 40 ? 39 : 40);
        localStorage.runs = JSON.stringify(next);
        localStorage.start = "0";
        save(next);
        begin(0);
        fail("");
      })
      .catch((e) => {
        if (live) fail(String(e));
      });
    return () => {
      live = false;
    };
  }, [ready ? time : 0, start, runs, retry]);
  if (!runs)
    return (
      <p role="alert">
        Saved experiments could not be read. Your data has been left in place.
      </p>
    );
  function record() {
    const t = start ? 0 : Math.ceil(Date.now() / 1000);
    try {
      localStorage.start = String(t);
      begin(t);
      fail("");
      ask(false);
    } catch (e) {
      fail(String(e));
    }
  }
  const elapsed = Math.min(300, Math.max(0, time - start));
  const pairs = runs.slice().reverse();
  const groups = [];
  for (let i = 0; i < pairs.length; i += 2)
    groups.unshift(
      <Comparison key={pairs[i].start} a={pairs[i]} b={pairs[i + 1]} />,
    );
  return (
    <>
      <section className="experiment">
        <div>
          <h2>
            {start
              ? runs.length % 2
                ? "Recording after the change"
                : "Recording baseline"
              : "Compare two five-minute runs"}
          </h2>
          <p>
            Unplug and keep brightness and workload steady. Leave this view open
            for five minutes. Change one thing before the second run.
          </p>
          {!!start && (
            <div className="progress">
              <progress
                value={elapsed}
                max="300"
                aria-label="Recording progress"
              />
              <span>
                {ready
                  ? "Finishing at the next scan…"
                  : 300 - elapsed + " s remaining"}
              </span>
            </div>
          )}
        </div>
        <button
          disabled={!time && !start}
          className={start ? "" : "primary ts-button"}
          onClick={record}
        >
          {start ? (
            <>
              <Square size={16} />
              Cancel recording
            </>
          ) : (
            <>
              <CircleDot size={16} />
              {runs.length % 2 ? "Record after change" : "Record baseline"}
            </>
          )}
        </button>
      </section>
      {error && (
        <div role="alert" className="notice">
          {error}
          {ready && <button onClick={() => again((n) => n + 1)}>Retry</button>}
        </div>
      )}
      <Conditions rows={sample.rows} time={time} period={period} />
      {groups}
      {!start && runs.length > 0 && (
        <div className="exports">
          {confirm ? (
            <>
              <span>Delete all saved run summaries?</span>
              <button autoFocus onClick={() => ask(false)}>
                Cancel
              </button>
              <button
                className="danger"
                onClick={() => {
                  try {
                    localStorage.runs = "[]";
                    save([]);
                    ask(false);
                  } catch (e) {
                    fail(String(e));
                  }
                }}
              >
                Delete summaries
              </button>
            </>
          ) : (
            <button onClick={() => ask(true)}>Clear saved runs</button>
          )}
        </div>
      )}
    </>
  );
}
