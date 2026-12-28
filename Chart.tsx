import React from "react";
import { Point, watts } from "./compare";
export function Chart({ points }: { points: Point[] }) {
  if (points.length < 2) return null;
  const last = points[0].time,
    start = points.at(-1)!.time;
  const series = [
    { label: "CPU", unit: "%", get: (p: Point) => p.cpu },
    { label: "Discharge", unit: "W", get: watts },
  ];
  return (
    <section>
      {series.map(({ get, label, unit }) => {
        const max =
          unit === "%" ? 100 : Math.max(1, ...points.map((x) => get(x) ?? 0));
        if (!points.some((p) => get(p) !== undefined)) return null;
        return (
          <div key={label}>
            <small>
              {label} · 0–{max.toFixed(1)} {unit}
            </small>
            <svg
              viewBox="0 0 600 64"
              role="img"
              aria-label={label + " history, oldest on left"}
              className="w-full"
            >
              {points.map((p) => {
                const value = get(p);
                if (value === undefined) return null;
                const x = (599 * (p.time - start)) / Math.max(1, last - start);
                return (
                  <line
                    key={p.time}
                    x1={x}
                    x2={x}
                    y1="64"
                    y2={63 - (62 * value) / max}
                    stroke="var(--accent)"
                    strokeWidth={Math.min(6, 500 / points.length)}
                  >
                    <title>
                      {new Date(p.time * 1000).toLocaleString()} ·{" "}
                      {value.toFixed(2)} {unit}
                    </title>
                  </line>
                );
              })}
            </svg>
          </div>
        );
      })}
      <div className="flex justify-between">
        <span>{new Date(start * 1000).toLocaleString()}</span>
        <span>{new Date(last * 1000).toLocaleString()}</span>
      </div>
    </section>
  );
}
