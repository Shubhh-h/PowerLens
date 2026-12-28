import { memo, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { cpuSegments } from "./format";
import { type Snapshot } from "./model";
import { Probe } from "./Probe";
import {
  spanSeconds,
  frame,
  mergePlot,
  unpack,
  type Frame,
  type Plot,
} from "./timeline";

export function usePlot(sample: Snapshot) {
  const committed = useRef<Frame[]>([]);
  const [prior, seed] = useState<Frame[]>([]);
  useEffect(() => {
    let active = true;
    function load() {
      if (document.hidden) return;
      invoke<Plot>("recent")
        .then((plot) => {
          if (active) seed(unpack(plot));
        })
        .catch(() => {
          /* Keep plotting incoming readings when storage is unavailable. */
        });
    }
    load();
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", load);
    };
  }, []);
  // Commit only a bounded window of live updates. The old array is never
  // mutated during rendering, including when the view is changing.
  const live = useMemo(
    () => mergePlot(committed.current, [frame(sample)]),
    [sample],
  );
  useEffect(() => {
    committed.current = live;
  }, [live]);
  return useMemo(() => mergePlot(prior, live), [prior, live]);
}

export const Trend = memo(function Trend({
  frames,
  time,
}: {
  frames: Frame[];
  time: number;
}) {
  const span = spanSeconds(frames);
  const { values, max, lines } = useMemo(() => {
    const segments = cpuSegments(frames, time);
    const values = segments.flat();
    const max = Math.max(
      25,
      Math.ceil(Math.max(...values.map((v) => v.cpu)) / 25) * 25,
    );
    const lines = segments.map((s) =>
      s.map((p) => [
        600 - ((time - p.time) * 600) / span,
        76 - (72 * p.cpu) / max,
      ]),
    );
    return {
      values: values.map((p) => ({ time: p.time, value: p.cpu })),
      max,
      lines,
    };
  }, [frames, time, span]);
  return (
    <div className="trend">
      <div className="plot">
        <svg
          viewBox="0 0 600 80"
          preserveAspectRatio="none"
          role="img"
          aria-label={
            "CPU load over " + span + " seconds, 0 to " + max + " percent"
          }
        >
          <path
            d="M0 4 H600 M0 40 H600 M0 76 H600"
            stroke="var(--line)"
            strokeDasharray="4 4"
          />
          {lines.map((line, i) => {
            const end = line.at(-1)!;
            const path =
              "M" +
              line
                .map((pair) => pair.map((n) => +n.toFixed(2)).join(" "))
                .join("L");
            return (
              <g key={i}>
                <path
                  d={path + "V76H" + line[0][0] + "Z"}
                  fill="currentColor"
                  opacity=".14"
                />
                <path
                  d={path}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.85"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={"M" + end.join(" ") + "h.01"}
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="5"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>
        {values.length < 2 ? (
          <span className="collect">
            {!values.length
              ? "Waiting for CPU readings…"
              : "Building the trend…"}
          </span>
        ) : (
          <Probe
            points={values}
            first={time - span}
            last={time}
            name="CPU"
            unit="%"
            max={max}
          />
        )}
        <small>{max}%</small>
        <small>0%</small>
      </div>
      <div className="axis">
        <span>{span / 60} min ago</span>
        <span>{span === 60 ? "30 s" : span / 120 + " min"}</span>
        <span>Now</span>
      </div>
    </div>
  );
});
