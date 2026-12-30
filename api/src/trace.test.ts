import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { getTrace, MAX_TRACES, recordStep, runWithTrace } from "./trace.js";

function record(type: string) {
  recordStep({ from: "api", to: "api", type, durationMs: null, status: "ok", detail: {} });
}

test("requests running at the same time keep separate steps", async () => {
  const run = (id: string, delay: number) =>
    runWithTrace(id, async () => {
      for (const n of [1, 2, 3]) {
        await sleep(delay);
        record(`${id}-${n}`);
      }
    });
  await Promise.all([run("trace-aa", 3), run("trace-bb", 5)]);

  for (const id of ["trace-aa", "trace-bb"]) {
    const steps = getTrace(id)!;
    assert.deepEqual(steps.map((s) => s.type), [`${id}-1`, `${id}-2`, `${id}-3`]);
    assert.deepEqual(steps.map((s) => s.seq), [1, 2, 3]);
    assert.ok(steps.every((s) => s.traceId === id));
  }
});

test("only the most recent traces are kept", () => {
  for (let i = 0; i <= MAX_TRACES; i++) runWithTrace(`evict-${i}`, () => record("x"));
  assert.equal(getTrace("evict-0"), undefined);
  assert.ok(getTrace("evict-1"));
  assert.ok(getTrace(`evict-${MAX_TRACES}`));
});

test("recording outside a trace does nothing", () => {
  assert.doesNotThrow(() => record("x"));
});
