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
  onInspect,
}: {
  frames: Frame[];
  time: number;
  onInspect: (time?: number) => void;
}) {
  const span = spanSeconds(frames);
  const { values, max, lines } = useMemo(() => {
    const segments = cpuSegments(frames, time);
    const values = segments.flat();
    const max = Math.min(
      100,
      Math.max(30, Math.ceil(Math.max(...values.map((v) => v.cpu)) / 30) * 30),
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
  const peak = values.length ? Math.max(...values.map((p) => p.value)) : 0;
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
          <defs>
            <linearGradient id="cpu-ink" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop stopColor="currentColor" stopOpacity=".16" />
              <stop offset="100%" stopColor="currentColor" stopOpacity=".015" />
            </linearGradient>
          </defs>
          <path
            d="M0 4H600 M0 28H600 M0 52H600 M0 76H600"
            stroke="var(--control)"
            strokeWidth="1"
            vectorEffect="non-scaling-stroke"
            strokeDasharray="2 4"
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
                  fill="url(#cpu-ink)"
                />
                <path
                  d={path}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
                <path
                  d={"M" + end.join(" ") + "h.01"}
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="5.5"
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </svg>
        {values.length < 2 ? (
          <span className="collect">
            {!values.length ? "First scan in progress" : "Building the trend…"}
          </span>
        ) : (
          <Probe
            points={values}
            first={time - span}
            last={time}
            name="CPU"
            onInspect={onInspect}
            unit="%"
            max={max}
          />
        )}
        <div className="y-axis" aria-hidden="true">
          {[3, 2, 1, 0].map((n) => (
            <small key={n}>{Math.round((n * max) / 3)}%</small>
          ))}
        </div>
      </div>
      <div className="axis">
        <span>{span / 60} min ago</span>
        <span>{span === 60 ? "30 s" : span / 120 + " min"}</span>
        <span>Now</span>
      </div>
      <div className="plot-info">
        {values.length > 0 && (
          <span>
            Peak <b>{+peak.toFixed(1)}%</b>
          </span>
        )}
        <span>
          {values.length} {values.length === 1 ? "sample" : "samples"}
        </span>
      </div>
    </div>
  );
});
