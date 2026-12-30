import type { Step } from "./trace";

const LABELS: Record<string, string> = {
  sql: "SQL",
  params: "Values for $1, $2, …",
  rows: "Rows returned",
  request: "Request",
  body: "Body",
  status: "Status",
  code: "Postgres error code",
  constraint: "Rule that was broken",
};

// The real data recorded for one step.
export default function StepDetails({ step }: { step: Step }) {
  return (
    <dl className="details">
      {step.durationMs !== null && (
        <div>
          <dt>Real duration</dt>
          <dd>
            {step.durationMs} ms
            {step.type === "browser.receive"
              ? ", from sending the request to getting the reply"
              : ", including the trip to the database and back"}
          </dd>
        </div>
      )}
      {Object.entries(step.detail)
        .filter(([, value]) => value !== undefined && value !== null)
        .map(([key, value]) => (
          <div key={key}>
            <dt>{LABELS[key] ?? key}</dt>
            <dd>
              <pre>{typeof value === "string" ? value : JSON.stringify(value, null, 2)}</pre>
            </dd>
          </div>
        ))}
    </dl>
  );
}
