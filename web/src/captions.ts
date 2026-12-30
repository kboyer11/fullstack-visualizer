import type { Step } from "./trace";

type Caption = { title: string; text: string };

// What each step means, keyed by step type. "error" replaces "ok" when the step failed.
const CAPTIONS: Record<string, { ok: Caption; error?: Caption }> = {
  "browser.send": {
    ok: {
      title: "The browser sends a request",
      text: "Your click became an HTTP request. It carries the seat and the name as JSON.",
    },
  },
  "api.validate": {
    ok: {
      title: "The API checks the input",
      text: "The API never trusts what a browser sends, so it checks the data before using it.",
    },
    error: {
      title: "The API rejects the input",
      text: "The data isn't valid, so the API stops here. The database is never asked.",
    },
  },
  "db.check": {
    ok: {
      title: "The API asks about the seat",
      text: "It sends the database a SQL query: does this seat exist, and does it have a ticket?",
    },
  },
  "db.check.result": {
    ok: {
      title: "The database answers",
      text: "Postgres sends back the rows that match the query.",
    },
    error: {
      title: "The query failed",
      text: "Postgres could not answer, so the API has to give up on this request.",
    },
  },
  "api.decide": {
    ok: {
      title: "The seat is free",
      text: "The seat exists and has no ticket, so the API carries on with the sale.",
    },
    error: {
      title: "The API refuses the sale",
      text: "This seat can't be sold, so the API stops here. Nothing is saved.",
    },
  },
  "db.insert": {
    ok: {
      title: "The API saves the ticket",
      text: "A second query asks Postgres to add a row to the tickets table.",
    },
  },
  "db.insert.result": {
    ok: {
      title: "The database confirms",
      text: "Postgres saved the row and sent it back, now with an ID and a time.",
    },
    error: {
      title: "The database refuses the ticket",
      text: "Postgres did not save the row. Code 23505 means someone else bought the seat a moment earlier.",
    },
  },
  "browser.receive": {
    ok: {
      title: "The browser gets the reply",
      text: "Status 201 means the ticket was created. The page then reloads the seat map.",
    },
    error: {
      title: "The browser gets a refusal",
      text: "The status code says the purchase failed, so the page shows an error message.",
    },
  },
};

export function captionFor(step: Step): Caption {
  const entry = CAPTIONS[step.type];
  if (!entry) return { title: step.type, text: "" };
  return step.status === "error" ? (entry.error ?? entry.ok) : entry.ok;
}
