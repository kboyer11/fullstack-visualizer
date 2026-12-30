import { newTraceId, type Step } from "./trace";

export type Seat = { id: number; label: string; taken: boolean };

export async function fetchSeats(): Promise<Seat[]> {
  const res = await fetch("/api/seats");
  if (!res.ok) throw new Error(`API returned ${res.status}`);
  return res.json();
}

export async function resetTickets(): Promise<void> {
  const res = await fetch("/api/reset", { method: "POST" });
  if (!res.ok) throw new Error(`API returned ${res.status}`);
}

export type Purchase = {
  error: string | null;
  sent: Step;
  received: Step;
};

export async function buyTicket(seatId: number, buyerName: string): Promise<Purchase> {
  const traceId = newTraceId();
  const method = "POST";
  const path = "/api/tickets";
  const body = { seatId, buyerName };

  const start = performance.now();
  const res = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json", "X-Trace-Id": traceId },
    body: JSON.stringify(body),
  });
  const reply = await res.json().catch(() => null);
  const durationMs = Number((performance.now() - start).toFixed(2));

  return {
    error: res.ok ? null : (reply?.error ?? `API returned ${res.status}`),
    sent: {
      traceId,
      seq: 0,
      from: "browser",
      to: "api",
      type: "browser.send",
      durationMs: null,
      status: "ok",
      detail: { request: `${method} ${path}`, body },
    },
    received: {
      traceId,
      seq: 0, // set once the API's steps are known
      from: "api",
      to: "browser",
      type: "browser.receive",
      durationMs,
      status: res.ok ? "ok" : "error",
      detail: { status: res.status, body: reply },
    },
  };
}
