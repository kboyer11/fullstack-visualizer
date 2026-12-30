import { newTraceId } from "../trace";

// One thing a tour server did, as it recorded it.
export type TourEvent = {
  type: string;
  by: string;
  req: number;
  ms?: number;
  db?: string;
  id?: number;
  seat?: string;
  buyer?: string;
  seats?: string[];
  copied?: boolean;
};

type Options = {
  no: number; // tells the requests of one run apart
  body?: object;
  oneServer?: boolean; // skip the load balancer
  down?: string; // a server that should act as if it is down
};

const EVENTS_TIMEOUT_MS = 8000;

// A set of requests that belong together, and what the servers recorded about them.
export function startRun() {
  const id = newTraceId();

  async function send(path: string, { no, body, oneServer, down }: Options) {
    const res = await fetch(`${oneServer ? "/one-server" : "/tour"}${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        "X-Run-Id": id,
        "X-Request-No": String(no),
        ...(body && { "Content-Type": "application/json" }),
        ...(down && { "X-Pretend-Down": down }),
      },
      body: body && JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`The server answered ${res.status}`);
    return res.json();
  }

  async function events(): Promise<TourEvent[]> {
    return send("/events", { no: 0, oneServer: true });
  }

  // The worker finishes after the reply, so wait until it has recorded enough.
  async function eventsAfter(type: string, count: number): Promise<TourEvent[]> {
    const giveUp = performance.now() + EVENTS_TIMEOUT_MS;
    while (performance.now() < giveUp) {
      const all = await events();
      if (all.filter((event) => event.type === type).length >= count) return all;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("The worker did not finish in time");
  }

  return { send, events, eventsAfter };
}
