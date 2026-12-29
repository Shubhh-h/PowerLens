import { memo, useEffect, useRef, useState } from "react";
import { Search, X, ChevronRight, SlidersHorizontal } from "lucide-react";
import { timestamp, type Metric, type Snapshot, type Page } from "./model";
import { display, label } from "./format";

const hints: Partial<Record<Page, string>> = {
  live: "Select a reading to see its source, method and sample time.",
  battery:
    "Flow is per battery. Charge rate excludes system load. Remaining time assumes a similar workload.",
  compute:
    "Active share is the time a GPU spent awake between scans. It does not measure rendering load.",
  sleep: "Sleep readings cover the time PowerLens was running.",
  apps: "CPU shares use total machine capacity. Open handles alone cannot confirm activity. Process permissions limit visibility.",
  doctor:
    "Select a reading to inspect its source. Some drivers omit optional readings.",
};
const MetricRow = memo(function MetricRow({ m }: { m: Metric }) {
  const [open, set] = useState(false);
  return (
    <details onToggle={(event) => set(event.currentTarget.open)}>
      <summary>
        <span>{label(m.id)}</span>
        {m.unit === "%" &&
          m.value !== null &&
          /^(CPU|GPU|Battery|App) /.test(m.id) && (
            <span className="load-meter" aria-hidden="true">
              <i
                style={{
                  width: Math.max(0, Math.min(Number(m.value), 100)) + "%",
                }}
              />
            </span>
          )}
        <b
          className={
            m.value === null
              ? "unavailable"
              : m.unit === "°C" && +m.value >= 90
                ? "warm"
                : ""
          }
        >
          {display(m)}
        </b>
        <ChevronRight size={15} />
      </summary>
      {open && (
        <div className="detail source">
          <div>
            <h3>{m.id}</h3>
            <code>{m.source}</code>
            {m.id === "System · Memory" && m.value && <p>{m.value}</p>}
            {m.error && <p>{m.error}</p>}
          </div>
          <div>
            <h3>{m.status}</h3>
            <span>
              {m.confidence} · {timestamp(m.time)}
            </span>
          </div>
        </div>
      )}
    </details>
  );
});
const groupOf = (id: string) => id.split(" · ")[0];
function groupRows(rows: Metric[], page: Page, missing: boolean, term: string) {
  const groups = new Map<string, Metric[]>();
  let count = 0;
  for (const m of rows) {
    if (page === "overview" && !m.id.startsWith("System · ")) continue;
    if (page === "doctor" ? missing && m.value !== null : m.value === null)
      continue;
    if (
      term &&
      ![m.id, label(m.id), display(m), m.value ?? "", m.source, m.status].some(
        (text) => text.toLowerCase().includes(term),
      )
    )
      continue;
    const name = groupOf(m.id);
    const group = groups.get(name) ?? [];
    group.push(m);
    groups.set(name, group);
    count++;
  }
  return { groups, count };
}
export function Readings({
  page,
  sample,
  initialTerm = "",
  initialMissing = false,
}: {
  page: Page;
  sample: Snapshot;
  initialTerm?: string;
  initialMissing?: boolean;
}) {
  const [query, filter] = useState(initialTerm),
    [missing, setMissing] = useState(initialMissing);
  const doctor = page === "doctor";
  const [category, setCategory] = useState("");
  const scoped = ["compute", "live", "doctor", "apps"].includes(page);
  const family = (m: Metric) =>
    page === "apps"
      ? m.id.includes(" · Handle ")
        ? "GPU handles"
        : m.id.endsWith(" · CPU")
          ? "CPU"
          : "Disk I/O"
      : m.id.split(" ")[0];
  const categories = scoped ? Array.from(new Set(sample.rows.map(family))) : [];
  if (category && !categories.includes(category)) categories.push(category);
  const collecting =
    ["live", "apps", "doctor"].includes(page) && !sample.detailed;
  const term = query.trim().toLowerCase();
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (page === "overview") return;
    function focusSearch(event: KeyboardEvent) {
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.altKey &&
        !event.metaKey &&
        !(event.target instanceof HTMLInputElement)
      ) {
        event.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    }
    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, [page]);
  const { groups, count } = groupRows(
    category ? sample.rows.filter((m) => family(m) === category) : sample.rows,
    page,
    missing,
    term,
  );
  const clear = () => {
    filter("");
    input.current?.focus();
  };
  return (
    <>
      {page !== "overview" && (
        <>
          <p className="hint">
            {sample.platform &&
            sample.platform !== "linux" &&
            page === "compute"
              ? "Processor load is measured across all logical CPUs. This platform has no passive GPU sleep provider."
              : sample.platform &&
                  sample.platform !== "linux" &&
                  page === "apps"
                ? "CPU shares use total machine capacity. Process and disk measurements need two scans. GPU handle inspection is available on Linux."
                : hints[page]}
          </p>
          <div className="filters">
            <div className="search">
              <Search size={17} />
              <input
                ref={input}
                type="text"
                aria-label="Filter readings"
                aria-keyshortcuts="/"
                placeholder="Filter readings…"
                value={query}
                onKeyDown={(e) => {
                  if (e.key === "Escape") filter("");
                }}
                onChange={(e) => filter(e.target.value)}
              />
              {query ? (
                <button aria-label="Clear filter" onClick={clear}>
                  <X size={16} />
                </button>
              ) : (
                <kbd aria-hidden="true">/</kbd>
              )}
            </div>
            {scoped && (
              <select
                aria-label="Reading group"
                className="category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="">All groups</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
            {doctor && (
              <div className="switch" role="group" aria-label="Sensor status">
                <button
                  aria-pressed={!missing}
                  onClick={() => setMissing(false)}
                >
                  All
                </button>
                <button aria-pressed={missing} onClick={() => setMissing(true)}>
                  Missing (
                  {category
                    ? sample.rows.filter(
                        (m) => m.value === null && family(m) === category,
                      ).length
                    : sample.missing}
                  )
                </button>
              </div>
            )}
            <small role="status">
              {count} {count === 1 ? "reading" : "readings"}
            </small>
          </div>
          {collecting && <p>Collecting process details at the next scan…</p>}
        </>
      )}
      {!count && !collecting && (
        <div className="empty">
          <SlidersHorizontal size={22} />
          <div>
            <h2>
              {term
                ? "No matching readings"
                : missing
                  ? "No missing readings"
                  : "No readings available yet"}
            </h2>
            {category ? (
              <button
                className="text-link"
                onClick={() => {
                  clear();
                  setCategory("");
                  setMissing(false);
                }}
              >
                Reset filters
              </button>
            ) : term ? (
              <button className="text-link" onClick={clear}>
                Clear filter
              </button>
            ) : missing ? (
              <button className="text-link" onClick={() => setMissing(false)}>
                Show all readings
              </button>
            ) : (
              <p>Check Sensor Doctor for unavailable sources.</p>
            )}
          </div>
        </div>
      )}
      {[...groups].map(([name, rows]) => (
        <div
          key={name}
          className={
            "group readings" + (page === "overview" ? " inventory" : "")
          }
        >
          {page !== "overview" && <h2>{name}</h2>}
          {rows.map((m) => (
            <MetricRow key={m.id + "@" + m.source} m={m} />
          ))}
        </div>
      ))}
    </>
  );
}
