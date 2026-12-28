import {
  ArrowRight,
  BatteryCharging,
  BatteryMedium,
  ChevronRight,
  Cpu,
  Gpu,
  Moon,
  Stethoscope,
  Thermometer,
  TriangleAlert,
  CircleHelp,
  Zap,
  Check,
} from "lucide-react";
import { diagnose } from "./rules";
import { display, label } from "./format";
import { Trend, usePlot } from "./Trend";
import { spanSeconds, gpuIntervals, type Frame } from "./timeline";
import type { Metric, Snapshot, Navigate } from "./model";

type Panel = { rows: Metric[]; navigate: Navigate };
function siblings(rows: Metric[], m: Metric | undefined) {
  const device = m?.id.split(" · ")[0];
  return (key: string) => rows.find((row) => row.id === device + " · " + key);
}
function Pack({ rows, pack, navigate }: Panel & { pack?: Metric }) {
  const get = siblings(rows, pack);
  const charge = get("capacity"),
    health = get("Health"),
    flow = get("Flow"),
    energy = get("energy_now"),
    full = get("energy_full"),
    remaining = get("Remaining");
  const id = pack?.id.split(" · ")[0];
  const charging = pack?.value === "Charging",
    using = pack?.value === "Discharging";
  const Icon = charging ? BatteryCharging : BatteryMedium;
  return (
    <div className="pack">
      <button className="instrument" onClick={() => navigate("battery", {})}>
        <Icon size={21} />
        Battery<small>{id?.replace(/^Battery /, "")}</small>
        <ChevronRight size={16} />
      </button>
      {!pack ? (
        <p>No battery detected. Check the Battery view for AC readings.</p>
      ) : (
        <>
          <div className="value">
            <strong>
              {charge?.value != null ? (
                <>
                  {+charge.value}
                  <span>%</span>
                </>
              ) : (
                "—"
              )}
            </strong>
            <span className={charging ? "charging" : ""}>
              {charging && <Zap size={15} />}
              {pack.value ?? pack.status}
            </span>
          </div>
          {charge?.value != null ? (
            <div className="gauge" aria-hidden="true">
              <div
                style={{
                  width: Math.max(0, Math.min(+charge.value, 100)) + "%",
                }}
              />
            </div>
          ) : (
            <small>Charge unavailable</small>
          )}
          <div className="energy">
            <span>
              {energy?.value != null
                ? display(energy) +
                  (full?.value != null ? " of " + display(full) : " stored")
                : "Stored energy unavailable"}
            </span>
            {remaining?.value != null && (
              <span title="Estimated at a similar workload">
                ~{display(remaining)} left
              </span>
            )}
          </div>
          <dl>
            <div>
              <dt>Health</dt>
              <dd>{display(health)}</dd>
            </div>
            <div>
              <dt>{using ? "Discharge" : charging ? "Charge rate" : "Flow"}</dt>
              <dd>
                {flow?.value != null ? (
                  <>
                    {display(flow)} <small>{flow.status}</small>
                  </>
                ) : flow ? (
                  <button
                    className="text-link"
                    onClick={() =>
                      navigate("doctor", { missing: true, term: id })
                    }
                  >
                    Unavailable
                    <CircleHelp size={14} />
                  </button>
                ) : (
                  "—"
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
}: {
  sample: Snapshot;
  navigate: Navigate;
  frames: Frame[];
}) {
  const { time, rows } = sample;
  const cpu = rows.find((m) => m.id === "CPU · cpu");
  const heat = rows.find(
    (m) =>
      m.unit === "°C" &&
      m.value != null &&
      /Package id|Tctl|Tdie|x86_pkg_temp|cpu_thermal/.test(m.id),
  );
  return (
    <div className="processor">
      <button className="instrument" onClick={() => navigate("compute", {})}>
        <Cpu size={19} />
        Processor load
        <ChevronRight size={16} />
      </button>
      <div className="value">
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
        {heat ? (
          <span
            title={heat.id}
            className={Number(heat.value) >= 90 ? "warm" : ""}
          >
            <Thermometer size={16} />
            {display(heat)}
          </span>
        ) : (
          <span>All logical CPUs</span>
        )}
      </div>
      <Trend frames={frames} time={time} />
    </div>
  );
}

function GraphicsDevice({
  rows,
  m,
  navigate,
  frames,
}: Panel & { m: Metric; frames: Frame[] }) {
  const name = m.id.split(" · ")[0],
    [, vendor, address] = name.split(" ");
  const get = siblings(rows, m);
  const share = get("Active share"),
    driver = get("Driver");
  const span = spanSeconds(frames);
  const spans = gpuIntervals(frames, name);
  const end = frames.at(-1)?.time ?? 0;
  const recorded = spans.filter((p) => p.share > 0).length;
  // Draw only observed intervals. The height is the active share, never
  // inferred GPU utilization. Suspended intervals use a separate baseline.
  let busy = "",
    idle = "";
  for (const s of spans) {
    const x = 600 - ((end - s.start) * 600) / span,
      width = ((600 * (s.end - s.start)) / span) * 0.86;
    const h = 3 + (17 * s.share) / 100;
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
          <svg
            viewBox="0 0 600 26"
            role="img"
            aria-label={message}
            preserveAspectRatio="none"
          >
            <path d="M0 21H600" stroke="var(--control)" strokeDasharray="5 6" />
            <path d={busy} fill="var(--accent)" />
            <path d={idle} fill="var(--blue)" />
          </svg>
        </span>
        <b>{share?.value != null ? display(share) : "—"}</b>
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
function Graphics({ rows, navigate, frames }: Panel & { frames: Frame[] }) {
  const cards = rows.filter(
    (m) => m.id.startsWith("GPU ") && m.id.endsWith("· State"),
  );
  return (
    <div className="group graphics">
      <div className="heading">
        <h2>Graphics</h2>
        <button className="text-link" onClick={() => navigate("compute", {})}>
          CPU &amp; GPU
          <ArrowRight size={15} />
        </button>
      </div>
      {!cards.length ? (
        <p>No graphics devices detected.</p>
      ) : (
        <>
          <div className="device-row columns">
            <span>Device</span>
            <span>Runtime state</span>
            <span>Last {spanSeconds(frames) / 60} min</span>
            <span title="Time active between scans">Active share</span>
          </div>
          {cards.map((m) => (
            <GraphicsDevice key={m.id} {...{ rows, m, navigate, frames }} />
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
function Diagnostics({
  sample,
  navigate,
}: {
  sample: Snapshot;
  navigate: Navigate;
}) {
  const { rows, missing } = sample;
  const findings = diagnose(rows);
  const thermal = findings
    .filter((d) => d.metric.unit === "°C")
    .sort((a, b) => Number(b.metric.value) - Number(a.metric.value));
  const visible = thermal.length
    ? [thermal[0], ...findings.filter((d) => d.metric.unit !== "°C")]
    : findings;
  return (
    <div className="group diagnostics">
      <div className="heading">
        <h2>Diagnostics</h2>
        <button
          className="text-link"
          onClick={() => navigate("doctor", { missing: missing > 0 })}
        >
          <Stethoscope size={16} />
          {missing
            ? missing + " missing reading" + (missing === 1 ? "" : "s")
            : "Sensor Doctor"}
          <ArrowRight size={15} />
        </button>
      </div>
      {!findings.length && (
        <p className="no-findings">
          <Check size={17} /> No findings from the available readings.
        </p>
      )}
      {visible.map((d) => {
        const m = d.metric,
          heat = m.unit === "°C",
          device = m.id.split(" · ")[0],
          battery = device.startsWith("Battery "),
          app = device.startsWith("App ");
        const detail =
          heat && thermal.length > 1
            ? thermal.length + " sensors · Peak " + display(m)
            : device + " · " + label(m.id) + " " + display(m);
        return (
          <details key={heat ? "thermal" : m.id}>
            <summary>
              <TriangleAlert className="warm" size={18} />
              <div>
                <b>{d.title}</b>
                <small>{detail}</small>
              </div>
              <small>{d.confidence} confidence</small>
              <ChevronRight size={16} />
            </summary>
            <div className="detail advice">
              {heat && thermal.length > 1 && (
                <div className="measured">
                  {thermal.map(({ metric }) => (
                    <div className="key-value" key={metric.id}>
                      <span>{label(metric.id)}</span>
                      <b>{display(metric)}</b>
                    </div>
                  ))}
                </div>
              )}
              <div>
                <h3>What to check</h3>
                <p>
                  {d.reason} {d.step}
                </p>
              </div>
              <div>
                <h3>How to verify</h3>
                <p>
                  {d.verify} {d.limit}
                </p>
              </div>
              <button
                className="text-link"
                onClick={() =>
                  navigate(battery ? "battery" : app ? "apps" : "compute", {
                    term: device,
                  })
                }
              >
                Inspect{" "}
                {heat
                  ? "temperatures"
                  : app
                    ? "process"
                    : battery
                      ? "battery"
                      : "graphics"}
                <ArrowRight size={15} />
              </button>
            </div>
          </details>
        );
      })}
    </div>
  );
}
export function Overview({
  sample,
  navigate,
}: {
  sample: Snapshot;
  navigate: Navigate;
}) {
  const { rows } = sample;
  const frames = usePlot(sample);
  const packs = rows.filter(
    (m) => m.id.startsWith("Battery ") && m.id.endsWith("· Status"),
  );
  return (
    <>
      <section className="instruments" aria-label="Battery and processor">
        <div>
          {packs.length ? (
            packs.map((pack) => (
              <Pack key={pack.id} {...{ rows, pack, navigate }} />
            ))
          ) : (
            <Pack rows={rows} navigate={navigate} />
          )}
        </div>
        <Processor {...{ sample, navigate, frames }} />
      </section>
      {!!packs.length && (
        <p className="caption">
          {packs.every((x) => x.value === "Discharging")
            ? "Discharge approximates load only on battery power."
            : "Battery readings cannot show total system draw while charging or idle."}
        </p>
      )}
      <Graphics {...{ rows, navigate, frames }} />
      <Diagnostics {...{ sample, navigate }} />
    </>
  );
}
