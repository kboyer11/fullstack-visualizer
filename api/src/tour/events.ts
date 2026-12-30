import { createClient } from "redis";

// Something one of the tour's servers did. Every process adds to the same list
// in Redis, so the browser can read the whole story from any server.
export type TourEvent = {
  type: string;
  by: string; // which server did it
  req: number; // which of the run's requests it belongs to
  ms?: number;
  [detail: string]: unknown;
};

export const VALID_RUN = /^[\w-]{8,64}$/;
const KEEP_SECONDS = 600;

export const redis = createClient({ url: process.env.REDIS_URL });
redis.on("error", (err: Error) => console.error("Redis:", err.message));

const serverName = process.env.SERVER_NAME ?? "server";

export async function record(run: string, event: Omit<TourEvent, "by">): Promise<void> {
  const key = `events:${run}`;
  await redis
    .multi()
    .rPush(key, JSON.stringify({ ...event, by: serverName }))
    .expire(key, KEEP_SECONDS)
    .exec();
}

export async function readEvents(run: string): Promise<TourEvent[]> {
  const items = await redis.lRange(`events:${run}`, 0, -1);
  return items.map((item) => JSON.parse(item));
}

export async function timed<T>(work: () => Promise<T>): Promise<[T, number]> {
  const start = performance.now();
  const result = await work();
  return [result, Number((performance.now() - start).toFixed(2))];
}
