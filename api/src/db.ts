import pg from "pg";
import { recordStep } from "./trace.js";

// One shared pool of connections to Postgres.
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});

// Runs a query and records it as two steps: the question and the answer.
// The duration is measured here in the API, so it includes the trip to
// Postgres and back.
export async function tracedQuery(type: string, sql: string, params: unknown[] = []) {
  const start = performance.now();
  const recordQuery = () =>
    recordStep({
      from: "api",
      to: "db",
      type,
      durationMs: Number((performance.now() - start).toFixed(2)),
      status: "ok",
      detail: { sql, params },
    });
  const recordResult = (status: "ok" | "error", detail: Record<string, unknown>) =>
    recordStep({ from: "db", to: "api", type: `${type}.result`, durationMs: null, status, detail });

  try {
    const result = await pool.query(sql, params);
    recordQuery();
    recordResult("ok", { rows: result.rows });
    return result;
  } catch (err) {
    recordQuery();
    // Only the code and rule name: full messages can include connection details.
    const { code, constraint } = err as { code?: string; constraint?: string };
    recordResult("error", { code, constraint });
    throw err;
  }
}
