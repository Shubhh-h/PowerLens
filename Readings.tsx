import { useState } from "react";
import { Search, X, ChevronRight } from "lucide-react";
import type { Metric, Snapshot } from "./main";
import { display, label } from "./format";

const hints = [
  "",
  "Current kernel readings",
  "Flows are per pack. Charging rates exclude system load. Runtime assumes a similar workload.",
  "Active share is runtime residency between scans. It does not measure rendering load.",
  "Sleep evidence is limited to observations while PowerLens runs.",
  "CPU shares use total machine capacity. Open handles do not prove activity. Visibility depends on process permissions.",
  "Expand a reading to inspect its source. Missing files may be normal for this driver.",
];

export function Readings({
  page,
  sample,
  missingOnly,
  setMissing,
}: {
  page: number;
  sample: Snapshot;
  missingOnly: boolean;
  setMissing: (v: boolean) => void;
}) {
  const [query, filter] = useState("");
  const doctor = page === 6;
  const collecting = [1, 5, 6].includes(page) && !sample.detailed;
  const groups = new Map<string, Metric[]>();
  const term = query.trim().toLowerCase();
  let count = 0;
  for (const m of sample.rows) {
    if (page === 0 && !m.id.startsWith("System · ")) continue;
    if (doctor ? missingOnly && m.value !== null : m.value === null) continue;
    if (
      term &&
      ![m.id, label(m.id), display(m), m.source].some((x) =>
        x.toLowerCase().includes(term),
      )
    )
      continue;
    const category = m.id.split(" · ")[0];
    const group = groups.get(category) ?? [];
    group.push(m);
    groups.set(category, group);
    count++;
  }
  return (
    <>
      {page > 0 && (
        <>
          <p className="hint">{hints[page]}</p>
          <div className="filters">
            <div className="search">
              <Search size={17} />
              <input
                type="text"
                aria-label="Filter readings"
                placeholder="Filter readings…"
                value={query}
                onKeyDown={(e) => {
                  if (e.key === "Escape") filter("");
                }}
                onChange={(e) => filter(e.target.value)}
              />
              {query && (
                <button aria-label="Clear filter" onClick={() => filter("")}>
                  <X size={16} />
                </button>
              )}
            </div>
            {doctor && (
              <div className="switch" role="group" aria-label="Sensor status">
                <button
                  aria-pressed={!missingOnly}
                  onClick={() => setMissing(false)}
                >
                  All
                </button>
                <button
                  aria-pressed={missingOnly}
                  onClick={() => setMissing(true)}
                >
                  Missing ({sample.missing})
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
        <p>
          {term
            ? "No matching readings. Try another name or source."
            : missingOnly
              ? "No missing readings in this sample."
              : "No readings available yet."}
        </p>
      )}
      {[...groups].map(([name, rows]) => (
        <div key={name} className="group">
          <h2>{page === 0 ? "System inventory" : name}</h2>
          {rows.map((m, i) => (
            <details key={m.id + i}>
              <summary>
                <span>{label(m.id)}</span>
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
              <div className="detail">
                <div>
                  {m.id} · {m.status} · {m.confidence} ·{" "}
                  {new Date(m.time * 1000).toLocaleTimeString()}
                </div>
                <code>{m.source}</code>
                {m.error && <p>{m.error}</p>}
              </div>
            </details>
          ))}
        </div>
      ))}
    </>
  );
}
