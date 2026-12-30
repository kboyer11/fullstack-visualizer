// Takes orders off the queue one at a time and saves them.
import { record, redis } from "./events.js";
import { deleteOldTickets, saveTicket, type Order } from "./tickets.js";

const CLEANUP_MS = 10 * 60 * 1000;

await redis.connect();
// Waiting for the next job blocks a connection, so that gets its own.
const queue = redis.duplicate();
queue.on("error", (err: Error) => console.error("Queue:", err.message));
await queue.connect();

setInterval(() => deleteOldTickets().catch((err) => console.error(err)), CLEANUP_MS);
console.log("worker waiting for orders");

while (true) {
  try {
    const job = await queue.blPop("orders", 0);
    if (!job) continue;
    const { run, req, order } = JSON.parse(job.element) as { run: string; req: number; order: Order };
    await record(run, { type: "worker.took", req, seat: order.seat, buyer: order.buyer });
    await saveTicket(run, req, order);
    await record(run, { type: "worker.done", req, seat: order.seat });
  } catch (err) {
    console.error(err);
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}
