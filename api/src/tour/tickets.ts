import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import { record, redis, timed } from "./events.js";
import { shardFor, type ShardName } from "./shard.js";

const connect = (host: string | undefined) => {
  const pool = new pg.Pool({ connectionString: `postgres://app:app@${host}:5432/tour`, max: 5 });
  pool.on("error", (err) => console.error(`${host}:`, err.message));
  return pool;
};

export const databases: Record<ShardName, pg.Pool> = {
  "db-a": connect("db-a"),
  "db-b": connect("db-b"),
};
const replica = connect("db-a-replica");

const CACHE_SECONDS = 60;
const REPLICA_TIMEOUT_MS = 3000;

export type Order = {
  seat: string;
  buyer: string;
  sharded?: boolean; // choose the database by seat, instead of always using A
  clearCache?: boolean;
  watchReplica?: boolean; // wait until the replica has the new row, and time it
};

export async function saveTicket(run: string, req: number, order: Order): Promise<number> {
  const { seat, buyer } = order;
  const db = order.sharded ? shardFor(seat) : "db-a";
  const [result, ms] = await timed(() =>
    databases[db].query("INSERT INTO tickets (run, seat, buyer) VALUES ($1, $2, $3) RETURNING id", [
      run,
      seat,
      buyer,
    ]),
  );
  const id: number = result.rows[0].id;
  await record(run, { type: "db.saved", req, db, id, seat, buyer, ms });

  if (order.watchReplica && db === "db-a") {
    const [copied, lag] = await timed(() => appearsInReplica(id));
    await record(run, { type: "replica.copied", req, id, seat, copied, ms: lag });
  }
  if (order.clearCache) {
    const [, clearMs] = await timed(() => redis.del(`sold:${run}`));
    await record(run, { type: "cache.cleared", req, ms: clearMs });
  }
  return id;
}

async function appearsInReplica(id: number): Promise<boolean> {
  const giveUp = performance.now() + REPLICA_TIMEOUT_MS;
  while (performance.now() < giveUp) {
    const { rowCount } = await replica.query("SELECT 1 FROM tickets WHERE id = $1", [id]);
    if (rowCount) return true;
    await sleep(2);
  }
  return false;
}

const SOURCES = {
  "db-a": databases["db-a"],
  "db-b": databases["db-b"],
  replica,
};
export type Source = keyof typeof SOURCES;

// Lists the seats sold in this run: from the cache if it can, otherwise from the databases.
// With sharding, no single database knows every seat, so the answers are combined.
export async function soldSeats(run: string, req: number, from: Source[], useCache: boolean) {
  const key = `sold:${run}`;
  if (useCache) {
    const [cached, ms] = await timed(() => redis.get(key));
    await record(run, { type: cached ? "cache.hit" : "cache.miss", req, ms });
    if (cached) return JSON.parse(cached) as string[];
  }

  const answers = await Promise.all(
    from.map(async (db) => {
      const [result, ms] = await timed(() =>
        SOURCES[db].query("SELECT seat FROM tickets WHERE run = $1 ORDER BY id", [run]),
      );
      const seats: string[] = result.rows.map((row) => row.seat);
      await record(run, { type: "db.read", req, db, seats, ms });
      return seats;
    }),
  );
  const seats = answers.flat().sort();

  if (useCache) {
    const [, setMs] = await timed(() => redis.set(key, JSON.stringify(seats), { EX: CACHE_SECONDS }));
    await record(run, { type: "cache.stored", req, seats, ms: setMs });
  }
  return seats;
}

// The tour only needs its rows while someone is watching. The replica copies the deletes from A.
export async function deleteOldTickets(): Promise<void> {
  for (const pool of Object.values(databases)) {
    await pool.query("DELETE FROM tickets WHERE created_at < now() - interval '1 hour'");
  }
}
