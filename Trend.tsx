import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Point } from "./compare";
import { cpuSegments } from "./format";

export function Trend({ time, cpu }: { time: number; cpu?: number }) {
  const [points, set] = useState<Point[]>([]);
  useEffect(() => {
    let live = true;
    invoke<{ entries: string[] }>("history", { settingsOnly: false })
      .then(({ entries }) => {
        if (!live) return;
        const prior = entries.map((s) => {
          const { time, cpu } = JSON.parse(s);
          return { time, cpu };
        });
        set((current) => [...prior.reverse(), ...current].slice(-122));
      })
      .catch(() => {
        /* Live samples can still build the plot if history is unavailable. */
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(
    () => set((old) => [...old.slice(-121), { time, cpu }]),
    [time, cpu],
  );
  const segments = cpuSegments(points, time);
  const values = segments.flat();
  const max = Math.max(
    25,
    Math.ceil(Math.max(...values.map((p) => p.cpu)) / 25) * 25,
  );
  const x = (t: number) => 300 - (time - t) / 2;
  const y = (v: number) => 56 - (v * 54) / max;
  return (
    <div className="trend">
      <div className="plot">
        <svg
          viewBox="0 0 300 58"
          preserveAspectRatio="none"
          role="img"
          aria-label={
            "CPU load over ten minutes. Vertical scale from 0 to " +
            max +
            " percent."
          }
        >
          <path
            d="M0 2 H300 M0 29 H300 M0 56 H300"
            stroke="var(--line)"
            strokeDasharray="3 3"
          />
          {segments.map((group, i) => {
            const line = group
              .map(({ time, cpu }) => x(time) + "," + y(cpu))
              .join(" ");
            const end = group.at(-1)!;
            return (
              <g key={i}>
                <polygon
                  points={
                    x(group[0].time) + ",56 " + line + " " + x(end.time) + ",56"
                  }
                  fill="currentColor"
                  opacity=".13"
                />
                <polyline
                  points={line}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
                <circle
                  cx={x(end.time)}
                  cy={y(end.cpu)}
                  r="2.5"
                  fill="currentColor"
                />
              </g>
            );
          })}
        </svg>
        {values.length < 2 && (
          <small className="collect">Collecting samples…</small>
        )}
        <small>{max}%</small>
        <small>0%</small>
      </div>
      <div className="axis">
        <span>10 min ago</span>
        <span>5 min</span>
        <span>Now</span>
      </div>
    </div>
  );
}
