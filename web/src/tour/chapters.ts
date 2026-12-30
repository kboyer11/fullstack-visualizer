import { startRun, type TourEvent } from "./requests";
import { tellStory, type BoxId, type Chapter, type Packet } from "./story";

const BUYERS = ["Ada", "Ben", "Cleo", "Dev", "Eve", "Finn"];
const order = (n: number) => ({ seat: `A${n}`, buyer: BUYERS[n - 1] });
const numbers = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

const asBox = (name: string | undefined) => name as BoxId;
const list = (seats: string[] | undefined) => (seats?.length ? seats.join(", ") : "none");
const soldRow = (seats: string[] | undefined) => ({
  id: `sold-${list(seats)}`,
  text: `sold: ${list(seats)}`,
});
const ticketRow = (e: TourEvent) => ({
  id: `ticket-${e.id}`,
  text: `#${e.id}  ${e.seat}  ${e.buyer}`,
  tone: "good" as const,
});

function finder(events: TourEvent[]) {
  return (type: string, req: number): TourEvent => {
    const event = events.find((e) => e.type === type && e.req === req);
    if (!event) throw new Error(`No "${type}" step was recorded`);
    return event;
  };
}

const oneServer: Chapter = {
  name: "One server",
  places: { browser: [0, 0], "node-1": [1, 0], "db-a": [2, 0] },
  async play() {
    const run = startRun();
    await run.send("/tickets", { no: 1, body: order(1), oneServer: true });
    const saved = finder(await run.events())("db.saved", 1);

    const s = tellStory();
    s.beat("One server does everything");
    s.add("node-1", { id: "r1", text: "Buy A1" });
    s.beat("A buyer asks for a seat", [{ from: "browser", to: "node-1", label: "Buy A1", kind: "request" }]);
    s.add("db-a", ticketRow(saved));
    s.beat("The server saves the ticket", [{ from: "node-1", to: "db-a", label: "INSERT", kind: "query" }]);
    s.beat("The database confirms", [
      { from: "db-a", to: "node-1", label: `✓ ${saved.ms} ms`, kind: "success" },
    ]);
    s.add("browser", { id: "done", text: "A1 is yours", tone: "good" });
    s.beat("The buyer gets the seat", [{ from: "node-1", to: "browser", label: "✓ 201", kind: "success" }]);
    return s.beats;
  },
};

const loadBalancer: Chapter = {
  name: "Load balancer",
  places: { browser: [0, 1], lb: [1, 1], "node-1": [2, 0], "node-2": [2, 1], "node-3": [2, 2] },
  async play() {
    const all = numbers(6);
    const run = startRun();
    await Promise.all(all.map((no) => run.send("/ping", { no })));
    const answered = finder(await run.events());

    const late = numbers(3);
    const outage = startRun();
    await Promise.all(late.map((no) => outage.send("/ping", { no, down: "node-2" })));
    const outageEvents = await outage.events();
    const rescued = finder(outageEvents);
    const refused = late.filter((no) => outageEvents.some((e) => e.type === "server.down" && e.req === no));

    const s = tellStory();
    s.beat("A load balancer shares the work");
    s.beat(
      "Six requests arrive at once",
      all.map((no) => ({ from: "browser", to: "lb", label: `Request ${no}`, kind: "request" })),
    );
    for (const no of all) {
      s.add(asBox(answered("server.answered", no).by), { id: `r${no}`, text: `Request ${no}` });
    }
    s.beat(
      "The servers take turns",
      all.map((no) => ({
        from: "lb",
        to: asBox(answered("server.answered", no).by),
        label: `Request ${no}`,
        kind: "request",
      })),
    );
    s.beat("The replies come back", [
      ...all.map((no): Packet => ({
        from: asBox(answered("server.answered", no).by),
        to: "lb",
        label: `✓ ${no}`,
        kind: "success",
      })),
      ...all.map((no): Packet => ({ from: "lb", to: "browser", label: `✓ ${no}`, kind: "success", wave: 1 })),
    ]);

    s.set("node-1", { rows: [] });
    s.set("node-2", { rows: [], down: true });
    s.set("node-3", { rows: [] });
    s.beat("Server 2 goes down");
    s.beat(
      "Three more requests arrive",
      late.map((no) => ({ from: "browser", to: "lb", label: `Request ${no}`, kind: "request" })),
    );
    for (const no of late.filter((n) => !refused.includes(n))) {
      s.add(asBox(rescued("server.answered", no).by), { id: `o${no}`, text: `Request ${no}` });
    }
    s.beat(
      refused.length === 1 ? "One lands on the broken server" : `${refused.length} land on the broken server`,
      late.map((no) => ({
        from: "lb",
        to: refused.includes(no) ? "node-2" : asBox(rescued("server.answered", no).by),
        label: `Request ${no}`,
        kind: "request",
      })),
    );
    for (const no of refused) {
      s.add(asBox(rescued("server.answered", no).by), { id: `o${no}`, text: `Request ${no}`, tone: "good" });
    }
    s.beat("The load balancer tries another server", [
      ...refused.map((no): Packet => ({ from: "node-2", to: "lb", label: "✕ 503", kind: "error" })),
      ...refused.map((no): Packet => ({
        from: "lb",
        to: asBox(rescued("server.answered", no).by),
        label: `Request ${no}`,
        kind: "request",
        wave: 1,
      })),
    ]);
    s.beat(
      "Every buyer still gets an answer",
      late.map((no) => ({ from: "lb", to: "browser", label: `✓ ${no}`, kind: "success" })),
    );
    return s.beats;
  },
};

const cache: Chapter = {
  name: "Cache",
  places: { browser: [0, 0.5], "node-1": [1, 0.5], cache: [2, 0], "db-a": [2, 1] },
  async play() {
    const run = startRun();
    const ask = (no: number) => run.send("/sold?cache=1", { no, oneServer: true });
    await run.send("/tickets", { no: 11, body: order(1), oneServer: true });
    await run.send("/tickets", { no: 12, body: order(2), oneServer: true });
    await ask(1);
    await ask(2);
    await run.send("/tickets", { no: 3, body: { ...order(3), clearCache: true }, oneServer: true });
    await ask(4);
    const find = finder(await run.events());
    const first = find("db.read", 1);
    const fresh = find("db.read", 4);
    const bought = find("db.saved", 3);

    const s = tellStory();
    s.add("db-a", ticketRow(find("db.saved", 11)), ticketRow(find("db.saved", 12)));
    s.beat("A cache remembers answers");
    s.beat("A buyer asks which seats are sold", [
      { from: "browser", to: "node-1", label: "Sold?", kind: "request" },
    ]);
    s.beat("The server looks in the cache first", [
      { from: "node-1", to: "cache", label: "GET sold", kind: "query" },
    ]);
    s.beat("It's a miss: nothing is stored yet", [
      { from: "cache", to: "node-1", label: "✕ Miss", kind: "error" },
    ]);
    s.beat("So it asks the database", [
      { from: "node-1", to: "db-a", label: "SELECT", kind: "query" },
      { from: "db-a", to: "node-1", label: `✓ ${first.ms} ms`, kind: "success", wave: 1 },
    ]);
    s.set("cache", { rows: [soldRow(first.seats)] });
    s.beat("The answer is stored for next time", [
      { from: "node-1", to: "cache", label: "SET sold", kind: "query" },
    ]);
    s.add("browser", soldRow(first.seats));
    s.beat("The buyer gets the answer", [
      { from: "node-1", to: "browser", label: list(first.seats), kind: "success" },
    ]);
    s.beat("The same question comes again", [
      { from: "browser", to: "node-1", label: "Sold?", kind: "request" },
      { from: "node-1", to: "cache", label: "GET sold", kind: "query", wave: 1 },
    ]);
    s.beat("It's a hit: the database is skipped", [
      { from: "cache", to: "node-1", label: `✓ ${find("cache.hit", 2).ms} ms`, kind: "success" },
      { from: "node-1", to: "browser", label: list(first.seats), kind: "success", wave: 1 },
    ]);
    s.add("db-a", ticketRow(bought));
    s.beat("Then someone buys seat A3", [
      { from: "browser", to: "node-1", label: "Buy A3", kind: "request" },
      { from: "node-1", to: "db-a", label: "INSERT", kind: "query", wave: 1 },
    ]);
    s.set("cache", { rows: [] });
    s.beat("The stored answer is now wrong, so it is deleted", [
      { from: "node-1", to: "cache", label: "DEL sold", kind: "error" },
    ]);
    s.set("cache", { rows: [soldRow(fresh.seats)] });
    s.beat("The next question fetches a fresh answer", [
      { from: "node-1", to: "db-a", label: "SELECT", kind: "query" },
      { from: "db-a", to: "node-1", label: list(fresh.seats), kind: "success", wave: 1 },
      { from: "node-1", to: "cache", label: "SET sold", kind: "query", wave: 2 },
    ]);
    return s.beats;
  },
};

const queue: Chapter = {
  name: "Queue",
  places: { browser: [0, 0], "node-1": [1, 0], queue: [2, 0], worker: [3, 0], "db-a": [4, 0] },
  async play() {
    const all = numbers(5);
    const run = startRun();
    await Promise.all(all.map((no) => run.send("/orders", { no, body: order(no), oneServer: true })));
    const events = await run.eventsAfter("worker.done", all.length);
    const find = finder(events);
    const taken = events.filter((e) => e.type === "worker.took");

    const s = tellStory();
    s.beat("A queue handles a rush");
    s.beat(
      "Five buyers order at once",
      all.map((no) => ({ from: "browser", to: "node-1", label: `Buy A${no}`, kind: "request" })),
    );
    s.add("queue", ...taken.map((e) => ({ id: `job${e.req}`, text: `${e.seat}  ${e.buyer}` })));
    s.beat(
      "The server only puts them in line",
      all.map((no) => ({ from: "node-1", to: "queue", label: `A${no}`, kind: "query" })),
    );
    s.add("browser", { id: "accepted", text: "5 orders accepted", tone: "good" });
    s.beat(
      "Buyers get a quick answer",
      all.map(() => ({ from: "node-1", to: "browser", label: "✓ 202", kind: "success" })),
    );
    for (const [i, job] of taken.entries()) {
      s.remove("queue", `job${job.req}`);
      s.set("worker", { rows: [{ id: `job${job.req}`, text: `Saved ${job.seat}` }] });
      s.add("db-a", ticketRow(find("db.saved", job.req)));
      s.beat(
        i === 0 ? "A worker takes the first order and saves it" : `Then order ${i + 1} of ${taken.length}`,
        [
          { from: "queue", to: "worker", label: `${job.seat}`, kind: "request" },
          { from: "worker", to: "db-a", label: "INSERT", kind: "query", wave: 1 },
        ],
      );
    }
    s.set("worker", { rows: [] });
    s.beat("The line is empty, and nothing was lost");
    return s.beats;
  },
};

const replica: Chapter = {
  name: "Read replica",
  places: { browser: [0, 0.5], "node-1": [1, 0.5], "db-a": [2, 0], replica: [2, 1] },
  async play() {
    const run = startRun();
    await run.send("/tickets", { no: 1, body: { ...order(1), watchReplica: true }, oneServer: true });
    await run.send("/sold?from=replica", { no: 2, oneServer: true });
    const find = finder(await run.events());
    const saved = find("db.saved", 1);
    const copy = find("replica.copied", 1);
    const read = find("db.read", 2);
    if (!copy.copied) throw new Error("The replica did not copy the ticket in time");

    const s = tellStory();
    s.beat("A replica is a live copy of the database");
    s.beat("A buyer takes a seat", [{ from: "browser", to: "node-1", label: "Buy A1", kind: "request" }]);
    s.add("db-a", ticketRow(saved));
    s.beat("Writes go to the main database", [
      { from: "node-1", to: "db-a", label: "INSERT", kind: "query" },
    ]);
    s.add("replica", ticketRow(saved));
    s.beat(`The replica has it ${copy.ms} ms later`, [
      { from: "db-a", to: "replica", label: `Copy #${saved.id}`, kind: "success" },
    ]);
    s.beat("Someone asks which seats are sold", [
      { from: "browser", to: "node-1", label: "Sold?", kind: "request" },
    ]);
    s.beat("Reads go to the copy", [
      { from: "node-1", to: "replica", label: "SELECT", kind: "query" },
      { from: "replica", to: "node-1", label: list(read.seats), kind: "success", wave: 1 },
    ]);
    s.add("browser", soldRow(read.seats));
    s.beat("The main database is left free for writes", [
      { from: "node-1", to: "browser", label: list(read.seats), kind: "success" },
    ]);
    return s.beats;
  },
};

const sharding: Chapter = {
  name: "Sharding",
  places: { browser: [0, 0.5], "node-1": [1, 0.5], "db-a": [2, 0], "db-b": [2, 1] },
  async play() {
    const all = numbers(6);
    const run = startRun();
    await Promise.all(
      all.map((no) => run.send("/tickets", { no, body: { ...order(no), sharded: true }, oneServer: true })),
    );
    const find = finder(await run.events());
    const saved = all.map((no) => find("db.saved", no));

    const s = tellStory();
    s.beat("Sharding splits the data between databases");
    s.beat(
      "Six orders arrive",
      all.map((no) => ({ from: "browser", to: "node-1", label: `Buy A${no}`, kind: "request" })),
    );
    for (const ticket of saved) s.add(asBox(ticket.db), ticketRow(ticket));
    s.beat(
      "The seat decides which database gets the ticket",
      saved.map((e) => ({ from: "node-1", to: asBox(e.db), label: `INSERT ${e.seat}`, kind: "query" })),
    );
    s.add("browser", { id: "done", text: "6 seats bought", tone: "good" });
    s.beat("Each database does only half the work", [
      ...saved.map((e): Packet => ({
        from: asBox(e.db),
        to: "node-1",
        label: `✓ ${e.seat}`,
        kind: "success",
      })),
      { from: "node-1", to: "browser", label: "✓ 6 seats", kind: "success", wave: 1 },
    ]);
    return s.beats;
  },
};

const together: Chapter = {
  name: "All together",
  places: {
    browser: [0, 1],
    lb: [1, 1],
    "node-1": [2, 0],
    "node-2": [2, 1],
    "node-3": [2, 2],
    cache: [3, 1],
    queue: [3, 2],
    replica: [4, 0],
    worker: [4, 2],
    "db-a": [5, 0],
    "db-b": [5, 1],
  },
  async play() {
    const run = startRun();
    const options = { sharded: true, clearCache: true, watchReplica: true };
    await run.send("/sold?from=all&cache=1", { no: 11 });
    await Promise.all([1, 2].map((no) => run.send("/orders", { no, body: { ...order(no), ...options } })));
    await run.eventsAfter("worker.done", 2);
    // The diagram has the clearest view of server 1, so skip turns until it is next.
    for (let i = 0; i < 3; i++) {
      if ((await run.send("/ping", { no: 12 })).server === "node-3") break;
    }
    await run.send("/sold?from=all&cache=1", { no: 3 });
    const events = await run.events();
    const find = finder(events);
    const taken = events.filter((e) => e.type === "worker.took");
    const reads = events.filter((e) => e.type === "db.read" && e.req === 3);
    const sold = find("cache.stored", 3).seats;
    const reader = asBox(find("cache.stored", 3).by);
    const serverFor = (no: number) => asBox(find("queue.added", no).by);

    const s = tellStory();
    s.set("cache", { rows: [soldRow([])] });
    s.beat("All the parts work as one system");
    s.beat(
      "Two buyers order seats",
      [1, 2].map((no) => ({ from: "browser", to: "lb", label: `Buy A${no}`, kind: "request" })),
    );
    for (const no of [1, 2]) s.add(serverFor(no), { id: `r${no}`, text: `Buy A${no}` });
    s.beat(
      "The load balancer picks a server for each",
      [1, 2].map((no) => ({ from: "lb", to: serverFor(no), label: `Buy A${no}`, kind: "request" })),
    );
    s.add("queue", ...taken.map((e) => ({ id: `job${e.req}`, text: `${e.seat}  ${e.buyer}` })));
    s.beat(
      "Both orders go in the queue",
      [1, 2].map((no) => ({ from: serverFor(no), to: "queue", label: `A${no}`, kind: "query" })),
    );
    s.add("browser", { id: "accepted", text: "2 orders accepted", tone: "good" });
    s.beat("The buyers get a quick answer", [
      ...[1, 2].map((no): Packet => ({ from: serverFor(no), to: "lb", label: "✓ 202", kind: "success" })),
      ...[1, 2].map((): Packet => ({ from: "lb", to: "browser", label: "✓ 202", kind: "success", wave: 1 })),
    ]);
    for (const job of taken) {
      const saved = find("db.saved", job.req);
      const db = asBox(saved.db);
      s.remove("queue", `job${job.req}`);
      s.set("worker", { rows: [{ id: `job${job.req}`, text: `Saving ${job.seat}` }] });
      s.add(db, ticketRow(saved));
      s.beat(`The worker saves ${job.seat} in database ${db === "db-a" ? "A" : "B"}`, [
        { from: "queue", to: "worker", label: `${job.seat}`, kind: "request" },
        { from: "worker", to: db, label: "INSERT", kind: "query", wave: 1 },
      ]);
      if (events.some((e) => e.type === "replica.copied" && e.req === job.req && e.copied)) {
        s.add("replica", ticketRow(saved));
        s.beat("The replica copies it", [
          { from: "db-a", to: "replica", label: `Copy #${saved.id}`, kind: "success" },
        ]);
      }
      if (job === taken[0]) {
        s.set("cache", { rows: [] });
        s.beat("The old answer is cleared from the cache", [
          { from: "worker", to: "cache", label: "DEL sold", kind: "error" },
        ]);
      }
    }
    s.set("worker", { rows: [] });
    s.add(reader, { id: "r3", text: "Sold?" });
    s.beat("A buyer asks which seats are sold", [
      { from: "browser", to: "lb", label: "Sold?", kind: "request" },
      { from: "lb", to: reader, label: "Sold?", kind: "request", wave: 1 },
    ]);
    s.beat("The cache has no answer", [
      { from: reader, to: "cache", label: "GET sold", kind: "query" },
      { from: "cache", to: reader, label: "✕ Miss", kind: "error", wave: 1 },
    ]);
    s.beat("Each database knows only its own seats, so both are asked", [
      ...reads.map((e): Packet => ({ from: reader, to: asBox(e.db), label: "SELECT", kind: "query" })),
      ...reads.map((e): Packet => ({
        from: asBox(e.db),
        to: reader,
        label: list(e.seats),
        kind: "success",
        wave: 1,
      })),
    ]);
    s.set("cache", { rows: [soldRow(sold)] });
    s.beat("The combined answer is stored in the cache", [
      { from: reader, to: "cache", label: "SET sold", kind: "query" },
    ]);
    s.add("browser", soldRow(sold));
    s.beat("The answer reaches the buyer", [
      { from: reader, to: "lb", label: list(sold), kind: "success" },
      { from: "lb", to: "browser", label: list(sold), kind: "success", wave: 1 },
    ]);
    return s.beats;
  },
};

export const CHAPTERS = [oneServer, loadBalancer, cache, queue, replica, sharding, together];
