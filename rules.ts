import type { Metric } from "./model";
export function diagnose(rows: Metric[]) {
  return rows
    .filter((x) => x.value !== null)
    .flatMap((m) => {
      const v = Number(m.value);
      const note = (
        title: string,
        reason: string,
        step: string,
        verify: string,
        limit: string,
        confidence = "Medium",
      ) => [
        {
          title,
          reason,
          step,
          verify,
          limit,
          confidence,
          metric: m,
          evidence: m.id + " = " + m.value + " " + m.unit,
          severity: "Review",
        },
      ];
      if (m.id.endsWith("· Health") && v < 80)
        return note(
          "Reduced full-charge capacity",
          "The pack stores less energy than its design rating.",
          "Check the manufacturer’s battery report.",
          "Compare full capacity again after a normal charge cycle.",
          "Firmware calibration affects this ratio. It does not indicate a high discharge rate.",
          "High",
        );
      if (
        m.id.startsWith("GPU") &&
        m.id.endsWith("Active share") &&
        v > 75 &&
        rows.filter((x) => x.id.endsWith("· State")).length > 1
      ) {
        if (
          rows.some(
            (x) =>
              x.id.startsWith(m.id.split(" ·")[0] + " · Output ") &&
              x.value === "enabled",
          )
        )
          return [];
        const holder = rows.find((x) =>
          x.id.includes("Handle " + m.id.split(" ·")[0]),
        );
        return note(
          "High graphics residency",
          "Runtime PM reported mostly active time. " +
            (holder?.id ?? "Check Applications for open graphics handles."),
          "Check external displays and graphics workloads.",
          "Repeat at idle with one optional application closed.",
          "A display GPU may need to stay active. A handle does not prove rendering.",
          "Low",
        );
      }
      if (m.id.startsWith("App ") && m.id.endsWith("· CPU") && v >= 10)
        return note(
          "Busy process",
          "This process used a substantial fraction of machine capacity.",
          "Check whether the work is expected.",
          "Repeat after the task finishes and compare discharge.",
          "Short bursts can be normal. No individual wattage is inferred.",
        );
      if (m.unit === "°C" && v >= 90)
        return note(
          "Elevated temperature",
          "Sustained load may be increasing fan activity.",
          "Inspect CPU load and airflow.",
          "Recheck after several minutes at idle.",
          "Thermal limits are device specific.",
        );
      return [];
    });
}
export function stale(time: number, now: number) {
  return now - time > 125;
}
