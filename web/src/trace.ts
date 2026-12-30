export type Actor = "browser" | "api" | "db";

// One thing that happened during a click. The API records most of these;
// the browser adds the first and last.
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

export function newTraceId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// Puts the browser's own steps around the ones the API recorded.
export async function loadSteps(sent: Step, received: Step): Promise<Step[]> {
  const res = await fetch(`/api/traces/${sent.traceId}`);
  if (!res.ok) throw new Error(`API returned ${res.status}`);
  const recorded: Step[] = await res.json();
  recorded.sort((a, b) => a.seq - b.seq);
  return [sent, ...recorded, received].map((step, seq) => ({ ...step, seq }));
}
