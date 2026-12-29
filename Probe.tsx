import { useState, useRef } from "react";
import { timestamp } from "./model";
import { nearestIndex } from "./timeline";

// One keyboard stop per series. Track the selected timestamp rather than
// its array offset, since incoming readings can evict the oldest observation.
export function Probe({
  points,
  first,
  last,
  unit,
  name,
  max,
  onInspect,
}: {
  points: { time: number; value: number }[];
  first: number;
  last: number;
  unit: string;
  name: string;
  max: number;
  onInspect?: (time?: number) => void;
}) {
  const [picked, setPicked] = useState<number>();
  const lastPick = useRef<number | undefined>(undefined);
  const select = (time?: number) => {
    if (time !== lastPick.current) {
      lastPick.current = time;
      setPicked(time);
      onInspect?.(time);
    }
  };
  if (!points.length || first >= last) return null;
  const index = points.findIndex((p) => p.time === picked);
  const point = points[index];
  const current = point ?? points.at(-1)!;
  const description =
    timestamp(current.time) + " · " + Number(current.value.toFixed(2)) + unit;
  const x = (100 * (current.time - first)) / (last - first);
  function inspect(e: React.PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const time =
      first + ((last - first) * (e.clientX - rect.left)) / rect.width;
    const nearest = points[nearestIndex(points, time)];
    select(
      Math.abs(nearest.time - time) <= Math.max(32.5, (last - first) * 0.018)
        ? nearest.time
        : undefined,
    );
  }
  return (
    <div
      className="probe"
      role="slider"
      tabIndex={0}
      aria-label={"Inspect " + name + " samples"}
      aria-valuemin={1}
      aria-valuemax={points.length}
      aria-valuenow={index < 0 ? points.length : index + 1}
      aria-valuetext={description}
      onPointerMove={inspect}
      onPointerDown={inspect}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") select(undefined);
      }}
      onBlur={() => select(undefined)}
      onFocus={(e) => {
        if (e.currentTarget.matches(":focus-visible"))
          select(points.at(-1)?.time);
      }}
      onKeyDown={(e) => {
        let n = index < 0 ? points.length - 1 : index;
        switch (e.key) {
          case "Home":
            n = 0;
            break;
          case "End":
            n = points.length - 1;
            break;
          case "ArrowLeft":
          case "ArrowDown":
            n--;
            break;
          case "ArrowRight":
          case "ArrowUp":
            n++;
            break;
          case "Escape":
            select(undefined);
            return;
          default:
            return;
        }
        e.preventDefault();
        select(points[Math.max(0, Math.min(points.length - 1, n))].time);
      }}
    >
      {point && (
        <>
          <i className="marker" style={{ left: x + "%" }}>
            <i style={{ top: 95 - (90 * point.value) / max + "%" }} />
          </i>
          <span
            className="readout"
            style={{ left: x + "%", transform: "translateX(-" + x + "%)" }}
          >
            {description}
          </span>
        </>
      )}
    </div>
  );
}
