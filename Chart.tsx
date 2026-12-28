import { Probe } from "./Probe";
import { memo } from "react";
import { type Point, watts } from "./compare";
import { dateTime } from "./model";

export const Chart = memo(function Chart({ points }: { points: Point[] }) {
  if (points.length < 2) return null;
  const last = points[0].time,
    first = points.at(-1)!.time,
    span = Math.max(1, last - first);
  const series = [
    {
      label: "Processor load",
      unit: "%",
      get: (p: Point) => p.cpu,
      color: "var(--blue)",
    },
    { label: "Discharge", unit: " W", get: watts, color: "var(--accent)" },
  ];
  return (
    <section className="history-plot">
      {series.map(({ get, label, unit, color }) => {
        const values = points.map(get);
        const available = values.filter(
          (v): v is number => v != null && Number.isFinite(v),
        );
        if (!available.length)
          return (
            <p key={label}>
              {unit === "%"
                ? "No CPU readings in this interval."
                : "Discharge requires a flow reading from every battery while on battery power."}
            </p>
          );
        const peak = Math.max(...available);
        const max = unit === "%" ? 100 : Math.max(1, Math.ceil(peak));
        // One path per series instead of a separate SVG line and title for each row.
        let bars = "";
        points.forEach((p, i) => {
          const value = values[i];
          if (value == null || !Number.isFinite(value)) return;
          const x = (3 + (594 * (p.time - first)) / span).toFixed(2);
          bars += "M" + x + " 64V" + (63 - (61 * value) / max).toFixed(2);
        });
        return (
          <div key={label}>
            <div className="heading">
              <h2>{label}</h2>
              <small>
                Peak {+peak.toFixed(2)}
                {unit}
              </small>
            </div>
            <div className="chart-surface">
              <svg
                viewBox="0 0 600 64"
                role="img"
                aria-label={
                  label +
                  " over time, oldest first. Scale from 0 to " +
                  max +
                  unit
                }
                preserveAspectRatio="none"
              >
                <path
                  d="M0 2H600M0 33H600M0 63H600"
                  stroke="var(--line)"
                  strokeDasharray="4 4"
                />
                <path
                  d={bars}
                  stroke={color}
                  strokeWidth={Math.min(5, 455 / points.length)}
                />
              </svg>
              <Probe
                points={points
                  .flatMap((p, i) => {
                    const value = values[i];
                    return value != null && Number.isFinite(value)
                      ? [{ time: p.time, value }]
                      : [];
                  })
                  .reverse()}
                name={label.toLowerCase()}
                first={first}
                last={last}
                unit={unit}
                max={max}
              />
            </div>
          </div>
        );
      })}
      <div className="axis">
        <span>{dateTime.format(first * 1000)}</span>
        <span>{dateTime.format(last * 1000)}</span>
      </div>
    </section>
  );
});
