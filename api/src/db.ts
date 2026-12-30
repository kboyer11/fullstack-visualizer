import pg from "pg";

// One shared pool of connections to Postgres.
// In a later stage this is where the query-tracing wrapper goes.
export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});
