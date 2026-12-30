// One of the identical servers behind the load balancer.
import express, { type ErrorRequestHandler, type Request } from "express";
import { readEvents, record, redis, timed, VALID_RUN } from "./events.js";
import { saveTicket, soldSeats, type Order, type Source } from "./tickets.js";

const name = process.env.SERVER_NAME ?? "server";
const app = express();
app.use(express.json({ limit: "10kb" }));

const runOf = (req: Request) => req.get("X-Run-Id")!;
const numberOf = (req: Request) => Number(req.get("X-Request-No")) || 1;

app.use(async (req, res, next) => {
  if (!VALID_RUN.test(req.get("X-Run-Id") ?? "")) {
    res.status(400).json({ error: "X-Run-Id must be 8 to 64 letters, digits, - or _" });
    return;
  }
  // Lets the tour show a server going down, without stopping one for real.
  if (req.get("X-Pretend-Down") === name) {
    await record(runOf(req), { type: "server.down", req: numberOf(req) });
    res.status(503).json({ error: `${name} is down` });
    return;
  }
  next();
});

app.get("/ping", async (req, res) => {
  await record(runOf(req), { type: "server.answered", req: numberOf(req) });
  res.json({ server: name });
});

app.post("/tickets", async (req, res) => {
  const order = readOrder(req.body);
  if (!order) {
    res.status(400).json({ error: "seat and buyer are required" });
    return;
  }
  res.status(201).json({ id: await saveTicket(runOf(req), numberOf(req), order), server: name });
});

const SOURCES_BY_NAME: Record<string, Source[]> = {
  replica: ["replica"],
  all: ["replica", "db-b"],
};

app.get("/sold", async (req, res) => {
  const from = SOURCES_BY_NAME[String(req.query.from)] ?? ["db-a"];
  const seats = await soldSeats(runOf(req), numberOf(req), from, req.query.cache === "1");
  res.json({ seats, server: name });
});

// Accepts the order now; the worker saves it later.
app.post("/orders", async (req, res) => {
  const order = readOrder(req.body);
  if (!order) {
    res.status(400).json({ error: "seat and buyer are required" });
    return;
  }
  const run = runOf(req);
  const number = numberOf(req);
  const job = JSON.stringify({ run, req: number, order });
  const { seat, buyer } = order;
  // Recorded before it is queued, or the worker could be recorded first.
  await record(run, { type: "queue.added", req: number, seat, buyer });
  const [waiting, ms] = await timed(() => redis.rPush("orders", job));
  res.status(202).json({ server: name, waiting, ms });
});

app.get("/events", async (req, res) => {
  res.json(await readEvents(runOf(req)));
});

function readOrder(body: Partial<Order> | undefined): Order | null {
  const { seat, buyer } = body ?? {};
  if (typeof seat !== "string" || !/^[A-Z]\d{1,2}$/.test(seat)) return null;
  if (typeof buyer !== "string" || buyer.length === 0 || buyer.length > 50) return null;
  return {
    seat,
    buyer,
    sharded: body?.sharded === true,
    clearCache: body?.clearCache === true,
    watchReplica: body?.watchReplica === true,
  };
}

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: "Invalid request body" });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Internal server error" });
};
app.use(onError);

await redis.connect();
app.listen(3000, () => console.log(`${name} listening`));
