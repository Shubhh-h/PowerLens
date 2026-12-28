import {
  ArrowRight,
  BatteryMedium,
  BatteryCharging,
  ChevronRight,
  Cpu,
  Gpu,
  Moon,
  Stethoscope,
  Thermometer,
  TriangleAlert,
} from "lucide-react";
import type { Metric, Snapshot } from "./main";
import { diagnose } from "./rules";
import { display, label } from "./format";
import { Trend } from "./Trend";

type Navigate = (page: number, missing?: boolean) => void;
function sibling(rows: Metric[], m: Metric, key: string) {
  return rows.find((row) => row.id === m.id.split(" · ")[0] + " · " + key);
}
function Pack({
  rows,
  pack,
  navigate,
}: {
  rows: Metric[];
  pack?: Metric;
  navigate: Navigate;
}) {
  const get = (name: string) => pack && sibling(rows, pack, name);
  const charge = get("capacity"),
    health = get("Health"),
    flow = get("Flow");
  const Icon = pack?.value === "Charging" ? BatteryCharging : BatteryMedium;
  return (
    <div className="pack">
      <button className="instrument" onClick={() => navigate(2)}>
        <Icon size={20} />
        Battery<small>{pack?.id.split(" ")[1]}</small>
        <ChevronRight size={15} />
      </button>
      {!pack ? (
        <p>No battery detected</p>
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
            <span>{pack.value ?? pack.status}</span>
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
          <dl>
            <div>
              <dt>Health</dt>
              <dd>{display(health)}</dd>
            </div>
            <div>
              <dt>Flow{flow?.value != null && " · " + flow.status}</dt>
              <dd>
                {flow?.value != null ? (
                  display(flow)
                ) : (
                  <button
                    className="text-link"
                    onClick={() => navigate(6, true)}
                  >
                    Unavailable
                    <ChevronRight size={14} />
                  </button>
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
  rows,
  time,
  navigate,
}: {
  rows: Metric[];
  time: number;
  navigate: Navigate;
}) {
  const cpu = rows.find((m) => m.id === "CPU · cpu");
  const heat = rows.find(
    (m) =>
      m.unit === "°C" && m.value != null && /Package id|Tctl|Tdie/.test(m.id),
  );
  return (
    <div className="processor">
      <button className="instrument" onClick={() => navigate(3)}>
        <Cpu size={19} />
        Processor load
        <ChevronRight size={15} />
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
      <Trend time={time} cpu={cpu?.value != null ? +cpu.value : undefined} />
    </div>
  );
}
function Graphics({ rows, navigate }: { rows: Metric[]; navigate: Navigate }) {
  const cards = rows.filter(
    (m) => m.id.startsWith("GPU ") && m.id.endsWith("· State"),
  );
  return (
    <div className="group">
      <div className="heading">
        <h2>Graphics</h2>
        <button className="text-link" onClick={() => navigate(3)}>
          CPU &amp; GPU
          <ArrowRight size={15} />
        </button>
      </div>
      {!cards.length ? (
        <p>No graphics devices detected</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Device</th>
              <th>PCI address</th>
              <th>Runtime state</th>
              <th title="Time active between scans, regardless of rendering load">
                Active share
              </th>
            </tr>
          </thead>
          <tbody>
            {cards.map((m) => {
              const [, vendor, address] = m.id.split(" ");
              const share = sibling(rows, m, "Active share");
              return (
                <tr key={m.id}>
                  <th scope="row">
                    <span>
                      <Gpu size={19} />
                      {vendor}
                    </span>
                  </th>
                  <td>
                    <code>{address}</code>
                  </td>
                  <td>
                    <span className={"state " + m.value}>
                      {m.value === "active" ? (
                        <i className="dot" />
                      ) : m.value === "suspended" ? (
                        <Moon size={14} />
                      ) : null}
                      {display(m)}
                    </span>
                  </td>
                  <td>{share?.value != null ? display(share) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {rows
        .filter((m) => m.id.endsWith("· Transition") && m.value)
        .map((m) => (
          <p key={m.id}>
            {m.id} · {m.value}
          </p>
        ))}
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
  const { rows, time, missing } = sample;
  const packs = rows.filter(
    (m) => m.id.startsWith("Battery ") && m.id.endsWith("· Status"),
  );
  const findings = diagnose(rows);
  const thermal = findings
    .filter((d) => d.metric.unit === "°C")
    .sort((a, b) => Number(b.metric.value) - Number(a.metric.value));
  const groupHeat = thermal.length > 1;
  const visible = groupHeat
    ? [...findings.filter((d) => d.metric.unit !== "°C"), thermal[0]]
    : findings;
  return (
    <>
      <section className="instruments" aria-label="Battery and processor">
        <div>
          {packs.length ? (
            packs.map((pack) => (
              <Pack key={pack.id} {...{ pack, rows, navigate }} />
            ))
          ) : (
            <Pack rows={rows} navigate={navigate} />
          )}
        </div>
        <Processor {...{ rows, time, navigate }} />
      </section>
      {!!packs.length && (
        <p className="caption">
          {packs.some((x) => x.value === "Discharging")
            ? "Discharge approximates load only on battery power."
            : "Whole-system consumption is unavailable from charging or idle batteries."}
        </p>
      )}
      <Graphics rows={rows} navigate={navigate} />
      <div className="group diagnostics">
        <div className="heading">
          <h2>Diagnostics</h2>
          <button
            className="text-link"
            onClick={() => navigate(6, missing > 0)}
          >
            <Stethoscope size={16} />
            {missing
              ? missing + " missing reading" + (missing === 1 ? "" : "s")
              : "Sensor Doctor"}
            <ArrowRight size={15} />
          </button>
        </div>
        {!findings.length && <p>No findings from the available readings.</p>}
        {visible.map((d) => {
          const grouped = groupHeat && d === thermal[0];
          const m = d.metric,
            source = m.id.split(" · ")[0];
          return (
            <details key={grouped ? "thermal" : m.id}>
              <summary>
                <TriangleAlert className="warm" size={18} />
                <div>
                  <b>{d.title}</b>
                  <small>
                    {grouped
                      ? thermal.length + " sensors · Peak " + display(m)
                      : source + " · " + label(m.id) + " " + display(m)}
                  </small>
                </div>
                <small>{d.confidence} confidence</small>
                <ChevronRight size={16} />
              </summary>
              <div className="detail">
                {grouped &&
                  thermal.map(({ metric }) => (
                    <div className="key-value" key={metric.id}>
                      <span>{label(metric.id)}</span>
                      <b>{display(metric)}</b>
                    </div>
                  ))}
                <p>
                  {d.reason} {d.step}
                </p>
                <h3>How to verify</h3>
                <p>
                  {d.verify} {d.limit}
                </p>
              </div>
            </details>
          );
        })}
      </div>
    </>
  );
}
