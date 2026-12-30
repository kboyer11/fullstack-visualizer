import type { Seat } from "./api";
import type { Step } from "./trace";

export type GateState = "idle" | "active" | "passed" | "failed" | "skipped";

// What each box shows at one moment of the replay. Everything here comes from
// the recorded steps and the seat map the buyer was looking at.
export type Scene = {
  order: { seatId: number; seatLabel: string; buyerName: string } | null;
  browser: {
    phase: "idle" | "sending" | "waiting" | "sold" | "refused";
    seatWasTaken: boolean;
    httpStatus: number | null;
  };
  gates: { name: string; state: GateState }[];
  db: {
    phase: "idle" | "lookup" | "saved" | "blocked";
    seatRows: { id: number; label: string }[];
    ticketFound: boolean;
    ticketId: number | null;
  };
};

const GATES = [
  { name: "Validate input", types: ["api.validate"] },
  { name: "Check seat", types: ["db.check", "db.check.result", "api.decide"] },
  { name: "Save ticket", types: ["db.insert", "db.insert.result"] },
];

// "landed" is false while the current step's packet is still travelling.
export function buildScene(steps: Step[], index: number, landed: boolean, seats: Seat[]): Scene {
  const find = (type: string) => steps.findIndex((step) => step.type === type);
  const started = (type: string) => find(type) !== -1 && find(type) <= index;
  const done = (type: string) =>
    started(type) && (find(type) < index || (find(type) === index && landed));
  const detail = (type: string) => steps[find(type)]?.detail;
  const firstRow = (type: string) => (detail(type)?.rows as Record<string, unknown>[])?.[0];

  const body = detail("browser.send")?.body as { seatId: number; buyerName: string } | undefined;
  const seat = seats.find((s) => s.id === body?.seatId);
  const reply = steps[find("browser.receive")];

  let stopped = false;
  const gates: Scene["gates"] = GATES.map(({ name, types }) => {
    let state: GateState = "idle";
    if (stopped) state = "skipped";
    else if (types.some((type) => done(type) && steps[find(type)].status === "error")) {
      state = "failed";
      stopped = true;
    } else if (done(types.at(-1)!)) state = "passed";
    else if (started(types[0])) state = "active";
    return { name, state };
  });
  gates.push({
    name: "Send reply",
    state: done("browser.receive") ? "passed" : started("browser.receive") ? "active" : "idle",
  });

  const insertFailed = steps[find("db.insert.result")]?.status === "error";
  return {
    order: body
      ? {
          seatId: body.seatId,
          seatLabel: seat?.label ?? `#${body.seatId}`,
          buyerName: body.buyerName,
        }
      : null,
    browser: {
      phase: !body
        ? "idle"
        : index === 0
          ? "sending"
          : !done("browser.receive")
            ? "waiting"
            : reply.status === "ok"
              ? "sold"
              : "refused",
      seatWasTaken: seat?.taken ?? false,
      httpStatus: done("browser.receive") ? Number(reply.detail.status) : null,
    },
    gates,
    db: {
      phase: done("db.insert")
        ? insertFailed
          ? "blocked"
          : "saved"
        : done("db.check")
          ? "lookup"
          : "idle",
      seatRows: nearbySeats(seats, body?.seatId),
      ticketFound: Boolean(firstRow("db.check.result")?.taken),
      ticketId: (firstRow("db.insert.result")?.id as number) ?? null,
    },
  };
}

// The seat being bought with its neighbours: three rows of the real seats table.
function nearbySeats(seats: Seat[], seatId: number | undefined): Seat[] {
  const at = Math.max(0, seats.findIndex((seat) => seat.id === seatId));
  const first = Math.max(0, Math.min(at - 1, seats.length - 3));
  return seats.slice(first, first + 3);
}
