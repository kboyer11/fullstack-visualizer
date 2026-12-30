import { AsyncLocalStorage } from "node:async_hooks";
import type { RequestHandler } from "express";

export type Actor = "browser" | "api" | "db";

export type Step = {
  traceId: string;
  seq: number;
  from: Actor;
  to: Actor;
  type: string;
  durationMs: number | null; // null when the step was not timed
  status: "ok" | "error";
  detail: Record<string, unknown>;
};

type Trace = { id: string; steps: Step[] };

export const MAX_TRACES = 500;
const VALID_ID = /^[\w-]{8,64}$/;

// Recent traces, oldest first. In memory only: a restart clears them.
const traces = new Map<string, Step[]>();

// Remembers which request the current code is running for, so requests
// handled at the same time never mix their steps.
const current = new AsyncLocalStorage<Trace>();

export function runWithTrace<T>(id: string, fn: () => T): T {
  const trace: Trace = { id, steps: [] };
  traces.delete(id); // a reused ID starts over, and counts as the newest
  traces.set(id, trace.steps);
  if (traces.size > MAX_TRACES) {
    traces.delete(traces.keys().next().value!);
  }
  return current.run(trace, fn);
}

// Adds a step to the current request's trace. Does nothing if it has none.
export function recordStep(step: Omit<Step, "traceId" | "seq">): void {
  const trace = current.getStore();
  if (!trace) return;
  trace.steps.push({ traceId: trace.id, seq: trace.steps.length + 1, ...step });
}

export function getTrace(id: string): Step[] | undefined {
  return traces.get(id);
}

// Traces any request that sends a usable X-Trace-Id header.
export const traceRequests: RequestHandler = (req, _res, next) => {
  const id = req.get("X-Trace-Id");
  if (id && VALID_ID.test(id)) {
    runWithTrace(id, () => next());
  } else {
    next();
  }
};
