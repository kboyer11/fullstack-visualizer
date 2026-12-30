import type { Step } from "./trace";

// What each step means, keyed by step type. "error" replaces "ok" when the step failed.
const CAPTIONS: Record<string, { ok: string; error?: string }> = {
  "browser.send": { ok: "The browser sends a request" },
  "api.validate": {
    ok: "The API checks the input",
    error: "The API rejects the input",
  },
  "db.check": { ok: "The API asks about the seat" },
  "db.check.result": {
    ok: "The database answers",
    error: "The query failed",
  },
  "api.decide": {
    ok: "The seat is free",
    error: "The API refuses the sale",
  },
  "db.insert": { ok: "The API saves the ticket" },
  "db.insert.result": {
    ok: "The database confirms",
    error: "The database refuses the ticket",
  },
  "browser.receive": {
    ok: "The browser gets the reply",
    error: "The browser gets a refusal",
  },
};

export function captionFor(step: Step): string {
  const entry = CAPTIONS[step.type];
  if (!entry) return step.type;
  return step.status === "error" ? (entry.error ?? entry.ok) : entry.ok;
}
