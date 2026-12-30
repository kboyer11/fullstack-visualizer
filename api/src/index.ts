import express, { type ErrorRequestHandler } from "express";
import { pool } from "./db.js";

const app = express();
app.use(express.json());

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

// Express 5 forwards errors thrown in async handlers here.
const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
};
app.use(onError);

const port = Number(process.env.PORT ?? 3000);
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
