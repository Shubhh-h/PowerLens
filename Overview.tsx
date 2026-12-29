import { memo, useState, useMemo } from "react";
import {
  ArrowRight,
  BatteryMedium,
  ChevronRight,
  Cpu,
  Gpu,
  Moon,
  Thermometer,
  CircleHelp,
  Zap,
  Plug,
  Unplug,
} from "lucide-react";
import { timestamp } from "./model";
import { display } from "./format";
import { Trend, usePlot } from "./Trend";
import { spanSeconds, gpuIntervals, type Frame } from "./timeline";
import type { Metric, Snapshot, Navigate } from "./model";
import { DoctorLink, IssueSummary } from "./IssuesPanel";
import type { Issue } from "./issues";

type Panel = { rows: Metric[]; navigate: Navigate };
function siblings(rows: Metric[], m?: Metric) {
  const device = m?.id.split(" · ")[0];
  return (key: string) => rows.find((row) => row.id === device + " · " + key);
}

// One calibrated scale. The cursor is continuous, while the etched ticks are
// drawn as two compact paths, so the instrument stays still between scans.
const gaugeAngle = (value: number) => ((-111 + value * 2.22) * Math.PI) / 180;
function coordinate(angle: number, r: number) {
  return (
    (112 + r * Math.sin(angle)).toFixed(2) +
    " " +
    (108 - r * Math.cos(angle)).toFixed(2)
  );
}
const scale = Array.from({ length: 51 }, (_, i) => {
  const angle = gaugeAngle(i * 2);
  return (
    "M" + coordinate(angle, 98) + "L" + coordinate(angle, i % 5 === 0 ? 78 : 84)
  );
});
const Gauge = memo(function Gauge({
  value,
  state,
}: {
  value?: number;
  state: string;
}) {
  const level = value == null ? undefined : Math.min(Math.max(value, 0), 100);
  const n = level == null || level === 0 ? 0 : 1 + Math.floor(level / 2);
  const Icon =
    state === "Charging" ? Zap : state === "Discharging" ? Unplug : Plug;
  return (
    <div className="meter">
      <svg viewBox="0 0 224 154" fill="none" aria-hidden="true">
        <path
          d={scale.slice(n).join("")}
          stroke="var(--track)"
          strokeWidth="3.1"
        />
        {n > 0 && (
          <path
            d={scale.slice(0, n).join("")}
            stroke="var(--trace)"
            strokeWidth="3.1"
          />
        )}
        {level != null && (
          <path
            d="M112 4V35"
            stroke="var(--accent)"
            strokeWidth="4"
            strokeLinecap="round"
            transform={"rotate(" + (-111 + level * 2.22) + " 112 108)"}
          />
        )}
      </svg>
      <div className="meter-value">
        {level != null ? (
          <strong>
            {+level.toFixed(1)}
            <span>%</span>
          </strong>
        ) : (
          <strong>—</strong>
        )}
        <span>
          <Icon size={15} />
          {state}
        </span>
      </div>
    </div>
  );
});

function Pack({ rows, pack, navigate }: Panel & { pack?: Metric }) {
  const get = siblings(rows, pack);
  const charge = get("capacity"),
    health = get("Health"),
    flow = get("Flow"),
    energy = get("energy_now"),
    full = get("energy_full"),
    remaining = get("Remaining");
  const id = pack?.id.split(" · ")[0];
  const online = rows.some(
    (m) =>
      m.id.startsWith("AC ") &&
      m.id.endsWith(" online") &&
      Number(m.value) === 1,
  );
  const state = pack?.value ?? pack?.status ?? "Unavailable";
  const charging = state === "Charging",
    using = state === "Discharging";
  return (
    <div className="pack">
      <button className="instrument" onClick={() => navigate("battery", {})}>
        <BatteryMedium size={20} />
        Battery
        {id && <small>{id.replace(/^Battery /, "")}</small>}
        <ChevronRight size={16} />
      </button>
      {!pack ? (
        <div className="mains">
          <Plug size={36} />
          <h2>{online ? "On AC power" : "Battery unavailable"}</h2>
          <p>No battery reported. Check the Battery view for power sources.</p>
        </div>
      ) : (
        <>
          <Gauge
            value={charge?.value != null ? +charge.value : undefined}
            state={state}
          />
          <p className="energy">
            {energy?.value != null
              ? display(energy) +
                (full?.value != null ? " of " + display(full) : " stored")
              : "Stored energy unavailable"}
            {remaining?.value != null && (
              <span title="Estimated at a similar workload">
                {" "}
                · ~{display(remaining)} left
              </span>
            )}
          </p>
          <dl className="pack-values">
            <div>
              <dt>Health</dt>
              <dd
                className={
                  health?.value != null && +health.value < 80 ? "warm" : ""
                }
              >
                {display(health)}
              </dd>
            </div>
            <div>
              <dt>{using ? "Discharge" : charging ? "Charge rate" : "Flow"}</dt>
              <dd>
                {flow?.value != null ? (
                  <span title={flow.status + " · " + flow.source}>
                    {display(flow)}
                    <small className="flow-kind">{flow.status}</small>
                  </span>
                ) : flow ? (
                  <button
                    className="text-link"
                    onClick={() =>
                      navigate("doctor", { missing: true, term: id })
                    }
                  >
                    {flow.source.includes("≥60") && energy?.value != null
                      ? "Estimating…"
                      : "Unavailable"}{" "}
                    <CircleHelp size={14} />
                  </button>
                ) : (
                  <span title="No charging or discharging rate reported">
                    —
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </>
      )}
    </div>
  );
}
function Processor({
  sample,
  navigate,
  frames,
  onInspect,
}: {
  onInspect: (time?: number) => void;
  sample: Snapshot;
  navigate: Navigate;
  frames: Frame[];
}) {
  const { time, rows } = sample;
  const cpu = rows.find((m) => m.id === "CPU · cpu");
  const thermal = rows.filter(
    (m) => m.id.startsWith("Thermal ") && m.unit === "°C" && m.value != null,
  );
  const heat =
    thermal.find((m) =>
      /Package id|Tctl|Tdie|x86_pkg_temp|cpu_thermal/.test(m.id),
    ) ?? thermal[0];
  return (
    <div className="processor">
      <div className="heading">
        <button className="instrument" onClick={() => navigate("compute", {})}>
          <Cpu size={18} />
          Processor load
          <ChevronRight size={16} />
        </button>
        {heat && (
          <button
            className={
              "temperature " + (Number(heat.value) >= 90 ? "warm" : "")
            }
            title={heat.id}
            onClick={() => navigate("compute", { term: "Thermal" })}
          >
            <Thermometer size={16} />
            {display(heat)}
          </button>
        )}
      </div>
      <div className="load-heading">
        <strong title={display(cpu)}>
          {cpu?.value != null ? (
            <>
              {Number((+cpu.value).toFixed(1))}
              <span>%</span>
            </>
          ) : (
            "—"
          )}
        </strong>
        <span>
          {cpu?.value == null
            ? "Waiting for two samples"
            : "Across all logical CPUs"}
        </span>
      </div>
      <Trend frames={frames} time={time} onInspect={onInspect} />
    </div>
  );
}
function GraphicsDevice({
  rows,
  m,
  navigate,
  frames,
  at,
}: Panel & { m: Metric; frames: Frame[]; at?: number }) {
  const name = m.id.split(" · ")[0],
    [, vendor, address] = name.split(" ");
  const get = siblings(rows, m);
  const share = get("Active share"),
    driver = get("Driver");
  const span = spanSeconds(frames);
  const { spans, end, busy, idle, message } = useMemo(() => {
    const spans = gpuIntervals(frames, name);
    const end = frames.at(-1)?.time ?? 0;
    const recorded = spans.filter((p) => p.share > 0).length;
    // Draw only observed intervals. The height is the active share, never
    // inferred GPU utilization. Suspended intervals use a separate baseline.
    let busy = "",
      idle = "";
    for (const s of spans) {
      const x = 600 - ((end - s.start) * 600) / span,
        width = Math.max(
          0.35,
          (600 * (s.end - s.start)) / span -
            Math.min(2.4, ((600 * (s.end - s.start)) / span) * 0.28),
        );
      const h = 3 + (16 * s.share) / 100;
      const bar =
        "M" +
        x.toFixed(2) +
        " 22h" +
        width.toFixed(2) +
        "v-" +
        h.toFixed(2) +
        "h-" +
        width.toFixed(2) +
        "Z";
      if (s.share > 0) busy += bar;
      else idle += bar;
    }
    const message = spans.length
      ? recorded +
        " of " +
        spans.length +
        " measured intervals included active time."
      : "Waiting for two consecutive counter readings.";
    return { spans, end, busy, idle, message };
  }, [frames, name, span]);
  const selected = at == null ? undefined : spans.find((s) => s.end === at);
  const selectedLabel = selected
    ? Number(selected.share.toFixed(2)) + "%"
    : "—";
  return (
    <details className="device">
      <summary className="device-row">
        <div className="device-name">
          <Gpu size={21} />
          <div>
            <b>{vendor || "GPU"}</b>
            <code>{address}</code>
          </div>
        </div>
        <span className={"state " + (m.value ?? "")}>
          {m.value === "active" ? (
            <i className="dot" />
          ) : m.value === "suspended" ? (
            <Moon size={15} />
          ) : null}
          {display(m)}
        </span>
        <span className="residency" title={message}>
          {!spans.length && <span className="caption">Collecting…</span>}
          <svg
            viewBox="0 0 600 26"
            role="img"
            aria-label={message}
            preserveAspectRatio="none"
          >
            <path d="M0 21H600" stroke="var(--control)" strokeDasharray="5 6" />
            <path d={busy} fill="var(--trace)" />
            <path d={idle} fill="var(--quiet)" />
            {at != null && (
              <path
                d={"M" + (600 - ((end - at) * 600) / span) + " 0V26"}
                vectorEffect="non-scaling-stroke"
                stroke="var(--accent)"
                strokeWidth="2.5"
              />
            )}
          </svg>
        </span>
        {at != null ? (
          <b className="past-share" title={"Interval ending " + timestamp(at)}>
            {selectedLabel}
          </b>
        ) : (
          <b>{share?.value != null ? display(share) : "—"}</b>
        )}
        <ChevronRight size={16} />
      </summary>
      <div className="detail device-detail">
        <div>
          <h3>
            {vendor} runtime{driver?.value ? " · " + driver.value : ""}
          </h3>
          <p>
            {message} Active share is the fraction of time the device was awake
            between scans. Rendering load is unknown.
          </p>
        </div>
        <button
          className="text-link"
          onClick={() => navigate("compute", { term: name })}
        >
          View readings
          <ArrowRight size={15} />
        </button>
      </div>
    </details>
  );
}
function Graphics({
  rows,
  navigate,
  frames,
  platform,
  at,
}: Panel & { frames: Frame[]; platform: Snapshot["platform"]; at?: number }) {
  const cards = rows.filter(
    (m) => m.id.startsWith("GPU ") && m.id.endsWith("· State"),
  );
  return (
    <div className="group graphics">
      <div className="heading">
        <h2>Graphics activity</h2>
        <button className="text-link" onClick={() => navigate("compute", {})}>
          CPU &amp; GPU
          <ArrowRight size={15} />
        </button>
      </div>
      {!cards.length ? (
        <p className="hint">
          {platform && platform !== "linux"
            ? "Passive GPU sleep counters are available on Linux only. PowerLens does not query the graphics driver here."
            : "No graphics devices reported runtime power states."}
        </p>
      ) : (
        <>
          <div className="device-row columns">
            <span>Device</span>
            <span>State now</span>
            <span>Last {spanSeconds(frames) / 60} min</span>
            <span
              className={at == null ? "" : "past-share"}
              title="Time active between scans"
            >
              {at != null ? timestamp(at) : "Active share"}
            </span>
          </div>
          {cards.map((m) => (
            <GraphicsDevice key={m.id} {...{ rows, m, navigate, frames, at }} />
          ))}
          {rows
            .filter((m) => m.id.endsWith("· Transition") && m.value)
            .map((m) => (
              <p className="caption" key={m.id}>
                {m.id.split(" · ")[0]} · {m.value}
              </p>
            ))}
        </>
      )}
    </div>
  );
}

export function Overview({
  sample,
  navigate,
  issues,
}: {
  sample: Snapshot;
  navigate: Navigate;
  issues: Issue[];
}) {
  const { rows } = sample;
  const frames = usePlot(sample);
  const [cursor, setCursor] = useState<number>();
  const at =
    cursor != null && frames.some((f) => f.time === cursor && f.cpu != null)
      ? cursor
      : undefined;
  const packs = rows.filter(
    (m) => m.id.startsWith("Battery ") && m.id.endsWith("· Status"),
  );
  return (
    <>
      <section className="instruments" aria-label="Battery and processor">
        <div className="packs">
          {packs.length ? (
            packs.map((pack) => (
              <Pack key={pack.id} {...{ rows, pack, navigate }} />
            ))
          ) : (
            <Pack rows={rows} navigate={navigate} />
          )}
        </div>
        <Processor {...{ sample, navigate, frames }} onInspect={setCursor} />
      </section>
      <Graphics
        {...{ rows, navigate, frames, at }}
        platform={sample.platform}
      />
      <IssueSummary {...{ issues, navigate }} />
      <div className="heading system-heading">
        <h2>System inventory</h2>
        <DoctorLink missing={sample.missing} navigate={navigate} />
      </div>
    </>
  );
}
