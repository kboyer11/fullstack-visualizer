import express, { type ErrorRequestHandler } from "express";
import { pool, tracedQuery } from "./db.js";
import { getTrace, recordStep, traceRequests } from "./trace.js";

const app = express();
app.use(express.json({ limit: "10kb" }));
app.use(traceRequests);

app.get("/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true });
});

// List every seat and whether a ticket exists for it.
app.get("/seats", async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT s.id, s.label, (t.id IS NOT NULL) AS taken
       FROM seats s
       LEFT JOIN tickets t ON t.seat_id = s.id
      ORDER BY s.id`,
  );
  res.json(rows);
});

const UNIQUE_VIOLATION = "23505"; // Postgres error code
const MAX_NAME_LENGTH = 50;
const MAX_SEAT_ID = 2_147_483_647; // largest Postgres INTEGER

function findProblem(seatId: unknown, name: string): string | null {
  if (!Number.isInteger(seatId) || Number(seatId) < 1 || Number(seatId) > MAX_SEAT_ID) {
    return "seatId must be a positive whole number";
  }
  if (name.length === 0 || name.length > MAX_NAME_LENGTH) {
    return `buyerName must be 1 to ${MAX_NAME_LENGTH} characters`;
  }
  return null;
}

// Buy a seat.
app.post("/tickets", async (req, res) => {
  const { seatId, buyerName } = req.body ?? {};
  const name = typeof buyerName === "string" ? buyerName.trim() : "";

  const invalid = findProblem(seatId, name);
  recordStep({
    from: "api",
    to: "api",
    type: "api.validate",
    durationMs: null,
    status: invalid ? "error" : "ok",
    detail: { seatId, buyerName, ...(invalid && { error: invalid }) },
  });
  if (invalid) {
    res.status(400).json({ error: invalid });
    return;
  }

  const { rows: seats } = await tracedQuery(
    "db.check",
    `SELECT s.label, (t.id IS NOT NULL) AS taken
  FROM seats s
  LEFT JOIN tickets t ON t.seat_id = s.id
 WHERE s.id = $1`,
    [seatId],
  );
  const seat = seats[0];
  const takenError = `Seat ${seat?.label} is already taken`;
  const refusal = !seat
    ? { status: 404, error: "That seat does not exist" }
    : seat.taken
      ? { status: 409, error: takenError }
      : null;
  recordStep({
    from: "api",
    to: "api",
    type: "api.decide",
    durationMs: null,
    status: refusal ? "error" : "ok",
    detail: refusal ?? { seat: seat.label, taken: false },
  });
  if (refusal) {
    res.status(refusal.status).json({ error: refusal.error });
    return;
  }

  try {
    const { rows } = await tracedQuery(
      "db.insert",
      `INSERT INTO tickets (seat_id, buyer_name)
VALUES ($1, $2)
RETURNING id, seat_id AS "seatId", buyer_name AS "buyerName", created_at AS "createdAt"`,
      [seatId, name],
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    // Someone bought the seat between our check and our insert.
    // The UNIQUE rule on seat_id stopped the double sale.
    if ((err as { code?: string }).code === UNIQUE_VIOLATION) {
      res.status(409).json({ error: takenError });
      return;
    }
    throw err;
  }
});

// Clear all tickets, so every seat is free again.
app.post("/reset", async (_req, res) => {
  await pool.query("DELETE FROM tickets");
  res.status(204).end();
});

// Return the recorded steps for one click.
app.get("/traces/:id", (req, res) => {
  const steps = getTrace(req.params.id);
  if (!steps) {
    res.status(404).json({ error: "Trace not found" });
    return;
  }
  res.json(steps);
});

// Express 5 forwards errors thrown in async handlers here.
const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  // express.json() rejects a malformed or oversized body with a 4xx status.
  if (err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: "Invalid request body" });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
};
app.use(onError);

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
