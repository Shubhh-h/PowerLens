import { diagnose } from "./rules";
import { display, label } from "./format";
import type { Metric, Page, Snapshot } from "./model";

export type Issue = {
  id: string;
  title: string;
  severity: "Error" | "Review";
  summary: string;
  reason: string;
  step: string;
  verify: string;
  limit: string;
  confidence: string;
  metrics: Metric[];
  target?: { page: Page; term: string; name: string; missing?: boolean };
};

function fault(m: Metric): Issue | undefined {
  const storage = m.id === "System · Storage error";
  const denied = m.status === "Permission denied";
  const failure = m.status === "Sensor fault";
  if (
    !storage &&
    !denied &&
    !failure &&
    !(
      m.status === "Unavailable" &&
      (m.error || m.id === "System · Battery access")
    )
  )
    return;
  if (
    m.id.startsWith("Battery ") &&
    m.id.endsWith(" · power_now") &&
    m.status === "Unavailable"
  ) {
    return {
      id: m.id,
      title: "Instant power unavailable",
      severity: "Review",
      summary: m.id.split(" · ")[0] + " · Power sensor",
      reason:
        "The battery driver did not supply an instantaneous power reading.",
      step: "While discharging, leave PowerLens open for at least a minute. If stored energy changes, it can estimate average power.",
      verify:
        "Open Battery and inspect Flow to see which method supplied the value.",
      limit:
        "The estimate covers the whole sample interval. A full battery on AC cannot show total system draw.",
      confidence: "High",
      metrics: [m],
      target: {
        page: "battery",
        term: m.id.split(" · ")[0],
        name: "Inspect battery",
      },
    };
  }
  const title = storage
    ? "History write failed"
    : denied
      ? "Reading needs permission"
      : failure
        ? "Invalid sensor reading"
        : "Sensor read failed";
  return {
    id: m.id,
    title,
    severity: storage || failure ? "Error" : "Review",
    summary: storage
      ? m.value || "Local database"
      : m.id.split(" · ")[0] + " · " + label(m.id),
    reason: storage
      ? "Live readings are available, but this sample could not be saved."
      : denied
        ? "The operating system denied read access to this source."
        : failure
          ? "The driver reported a fault or a value outside the supported range."
          : "The source did not return a usable value.",
    step: storage
      ? "Check free space and write access to the PowerLens data folder."
      : denied
        ? "Check whether the source is readable by your account. You can keep monitoring the other sensors."
        : "Check the device and compare the same reading in your system monitor.",
    verify: storage
      ? "Open History after the next scan and check for a new timestamp."
      : "Open Sensor Doctor and check this source after the next scan.",
    limit: storage
      ? "Missed samples will leave a gap."
      : "This finding concerns the reading. It cannot establish a hardware fault.",
    confidence: "High",
    metrics: [m],
    target: storage
      ? { page: "history", term: "", name: "Open history" }
      : { page: "doctor", term: m.id, missing: true, name: "Inspect sensor" },
  };
}

function review(d: ReturnType<typeof diagnose>[number]): Issue {
  const m = d.metric;
  const device = m.id.split(" · ")[0];
  const heat = m.unit === "°C";
  const battery = device.startsWith("Battery ");
  const app = device.startsWith("App ");
  return {
    ...d,
    id: heat ? "thermal" : m.id,
    severity: "Review",
    summary: device + " · " + label(m.id) + " " + display(m),
    metrics: [m],
    target: {
      page: battery ? "battery" : app ? "apps" : "compute",
      term: heat ? "Thermal" : device,
      name:
        "Inspect " +
        (heat
          ? "temperatures"
          : app
            ? "process"
            : battery
              ? "battery"
              : "graphics"),
    },
  };
}

export function issuesFor(sample: Snapshot, error = ""): Issue[] {
  if (error)
    return [
      {
        id: "sampler",
        severity: "Error",
        title: "Monitoring interrupted",
        summary: error,
        reason: "New readings cannot reach the window.",
        step: "Retry the connection to the sampler.",
        verify: "Check that the live timestamp advances at the next sample.",
        limit: "Old readings are hidden while the connection is unavailable.",
        confidence: "High",
        metrics: [],
      },
    ];
  const rows = sample.signals?.length
    ? [...sample.rows, ...sample.signals]
    : sample.rows;
  const result: Issue[] = [];
  for (const row of rows) {
    const problem = fault(row);
    if (problem) result.push(problem);
  }
  const findings = diagnose(rows);
  const hot = findings
    .filter((d) => d.metric.unit === "°C")
    .sort((a, b) => Number(b.metric.value) - Number(a.metric.value));
  if (hot.length) {
    const group = review(hot[0]);
    group.metrics = hot.map((d) => d.metric);
    if (hot.length > 1)
      group.summary =
        hot.length + " sensors · Peak " + display(group.metrics[0]);
    result.push(group);
  }
  for (const d of findings) {
    if (d.metric.unit !== "°C") result.push(review(d));
  }
  return result.sort(
    (a, b) => Number(b.severity === "Error") - Number(a.severity === "Error"),
  );
}
