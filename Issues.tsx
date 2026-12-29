import { useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  RefreshCw,
  Stethoscope,
  TriangleAlert,
} from "lucide-react";
import type { Navigate } from "./model";
import { timestamp } from "./model";
import { display } from "./format";
import type { Issue } from "./issues";

export function IssueMark({ issue }: { issue: Issue }) {
  return issue.severity === "Error" ? (
    <CircleAlert className="error-ink" size={18} />
  ) : (
    <TriangleAlert className="warm" size={18} />
  );
}
export function DoctorLink({
  missing,
  navigate,
}: {
  missing: number;
  navigate: Navigate;
}) {
  return (
    <button
      className="text-link"
      onClick={() => navigate("doctor", { missing: missing > 0 })}
    >
      <Stethoscope size={16} />
      {missing
        ? missing + " missing reading" + (missing === 1 ? "" : "s")
        : "Sensor Doctor"}
      <ArrowRight size={15} />
    </button>
  );
}
export function IssueSummary({
  issues,
  navigate,
}: {
  issues: Issue[];
  navigate: Navigate;
}) {
  return (
    <section className="group diagnostics">
      <div className="heading">
        <h2>
          Issues <span className="section-count">{issues.length}</span>
        </h2>
        <button className="text-link" onClick={() => navigate("issues", {})}>
          View all <ArrowRight size={15} />
        </button>
      </div>
      {issues.length ? (
        issues.slice(0, 3).map((issue) => (
          <button
            className="issue-row"
            key={issue.id}
            onClick={() => navigate("issues", { issue: issue.id })}
          >
            <IssueMark issue={issue} />
            <span>
              <b>{issue.title}</b>
              <small>{issue.summary}</small>
            </span>
            <span className={issue.severity === "Error" ? "error-ink" : "warm"}>
              {issue.severity}
            </span>
            <ChevronRight size={16} />
          </button>
        ))
      ) : (
        <div className="no-findings">
          <CircleCheck size={18} />
          No issues found in the available readings.
        </div>
      )}
    </section>
  );
}
const choices = ["All", "Errors", "Review"] as const;
export function Issues({
  issues,
  missing,
  initialId,
  navigate,
  reconnect,
}: {
  issues: Issue[];
  missing: number;
  initialId?: string;
  navigate: Navigate;
  reconnect: () => void;
}) {
  const [filter, choose] = useState<(typeof choices)[number]>("All");
  const [selected, select] = useState(initialId);
  const count = issues.filter((i) => i.severity === "Error").length;
  const list = issues.filter(
    (i) =>
      filter === "All" ||
      i.severity === (filter === "Errors" ? "Error" : "Review"),
  );
  const finding = list.find((i) => i.id === selected) ?? list[0];
  return (
    <>
      <div className="issue-controls">
        <div className="switch" role="group" aria-label="Filter issues">
          {choices.map((key, i) => (
            <button
              key={key}
              aria-pressed={key === filter}
              onClick={() => {
                choose(key);
                select(undefined);
              }}
            >
              {key}{" "}
              <span>{[issues.length, count, issues.length - count][i]}</span>
            </button>
          ))}
        </div>
        <DoctorLink {...{ missing, navigate }} />
      </div>
      {finding ? (
        <div className="issue-inspector">
          <section className="inbox" aria-label="Current issues">
            {list.map((i) => (
              <button
                key={i.id}
                className="inbox-row"
                aria-pressed={finding.id === i.id}
                aria-controls="evidence"
                onClick={() => {
                  select(i.id);
                  if (window.matchMedia("(max-width:760px)").matches)
                    document
                      .getElementById("evidence")
                      ?.scrollIntoView({ block: "start" });
                }}
              >
                <IssueMark issue={i} />
                <span>
                  <b>{i.title}</b>
                  <small>{i.summary}</small>
                </span>
                <ChevronRight size={15} />
              </button>
            ))}
          </section>
          <article key={finding.id} className="evidence" id="evidence">
            <h2>{finding.title}</h2>
            <div className="issue-meta">
              <span
                className={finding.severity === "Error" ? "error-ink" : "warm"}
              >
                <IssueMark issue={finding} />
                {finding.severity}
              </span>
              <span>{finding.confidence} confidence</span>
            </div>
            <p>{finding.reason}</p>
            {!!finding.metrics.length && (
              <section className="evidence-list">
                <h3>Evidence</h3>
                {finding.metrics.map((m) => (
                  <div key={m.id} className="evidence-row">
                    <div className="key-value">
                      <span>{m.id}</span>
                      <b>{display(m)}</b>
                    </div>
                    <code>{m.source}</code>
                    <small>
                      {m.status} · {timestamp(m.time)}
                    </small>
                    {m.error && <p>{m.error}</p>}
                  </div>
                ))}
              </section>
            )}
            <h3>What to check</h3>
            <p>{finding.step}</p>
            <h3>How to verify</h3>
            <p>
              {finding.verify} {finding.limit}
            </p>
            {finding.target ? (
              <button
                className="primary ts-button"
                onClick={() => {
                  const t = finding.target!;
                  navigate(t.page, { term: t.term, missing: t.missing });
                }}
              >
                {finding.target.name}
                <ArrowRight size={16} />
              </button>
            ) : (
              <button className="primary ts-button" onClick={reconnect}>
                <RefreshCw size={16} />
                Retry
              </button>
            )}
          </article>
        </div>
      ) : (
        <div className="empty">
          <CircleCheck size={24} />
          <div>
            <h2>
              {filter === "All"
                ? "No current issues"
                : filter === "Errors"
                  ? "No current errors"
                  : "Nothing to review"}
            </h2>
            <p>
              {filter === "All"
                ? "PowerLens checks each new sample. Sensor Doctor lists readings your device does not provide."
                : "Select All to see every current finding."}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
