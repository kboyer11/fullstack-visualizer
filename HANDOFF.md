# Handoff: Full-Stack Visualizer

Working title. Status: idea agreed, no code written yet.

## Goal

A learning site where you use a small, real full-stack app and watch its parts work together. The app is on the left. A live diagram of the browser, API, and database is on the right. Each click on the left is replayed on the right in slow motion, with short captions explaining each step.

It must look good, run locally first, and be deployable online later.

## Decided

- The integration is real: real frontend, real API, real database. No scripted fake flow.
- The visuals show the parts interacting as they interact.
- Prompts/captions appear alongside the steps. The purpose is learning.
- No quiz.
- No large architecture. A normal full-stack app is enough.
- Separate from the URL shortener project.

## Proposed defaults (change freely)

- **Example app:** a fake ticket shop with one event and a small seat map
- **Frontend:** React + TypeScript (Vite), React Flow for the diagram
- **API:** Node + Express + TypeScript
- **Database:** PostgreSQL
- **Local run:** Docker Compose, one command: `docker compose up`

## Version 1 scope

One action, end to end: **Buy ticket**.

1. User selects a seat and clicks "Buy ticket"
2. Browser sends `POST /tickets`
3. API validates the input
4. API checks the seat, then inserts the ticket in Postgres
5. Postgres returns the new row
6. API responds and the seat map updates
7. The diagram replays those steps

### Done when

- [ ] `docker compose up` starts everything from a fresh clone
- [ ] Buying a seat saves a row that survives a page refresh
- [ ] The diagram replays steps recorded from that actual request
- [ ] Each step has a caption
- [ ] Clicking a step shows its real data: request body, SQL, response, or duration
- [ ] Buying a taken seat returns 409, and the diagram shows where it was rejected
- [ ] The replay can be paused, stepped through, and run again
- [ ] A reset button clears all tickets

### Not in version 1

Login, payments, load balancer, multiple servers, cache, queue, Kubernetes, quizzes, and free-text prompts.

## How tracing works

1. The browser creates a trace ID for each click and sends it as an `X-Trace-Id` header.
2. The API records a step for each thing it does under that ID. A small wrapper around the database client records each query.
3. The API finishes the trace before sending its response.
4. The browser fetches `GET /traces/:id`, adds its own send and receive steps, and plays them in order.

No WebSockets are needed, because the replay starts after the request finishes.

### Step format

```json
{
  "traceId": "a1b2c3",
  "seq": 3,
  "from": "api",
  "to": "db",
  "type": "db.query",
  "durationMs": 2.4,
  "status": "ok",
  "detail": {
    "sql": "INSERT INTO tickets (seat_id, buyer_name) VALUES ($1, $2) RETURNING *",
    "params": [12, "Sam"]
  }
}
```

`from` and `to` are `browser`, `api`, or `db`. They can be the same for internal work such as validation.

### Rules

- Order steps by `seq`, not by comparing browser and server clocks, which may not match.
- Show true durations as text. Replay speed is separate and must be labelled as slowed down.
- Database steps are measured from the API side, so their durations include the trip to Postgres and back.
- Keep only the most recent 500 traces, in memory. They do not need a table.
- Captions live in one file keyed by step `type`, so wording can change without touching the logic.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/seats` | List seats and whether each is taken |
| POST | `/tickets` | Buy a seat: `{ "seatId": 12, "buyerName": "Sam" }` |
| GET | `/traces/:id` | Return the recorded steps for one click |
| POST | `/reset` | Clear all tickets |

## Database

```sql
CREATE TABLE seats (
  id    SERIAL PRIMARY KEY,
  label TEXT NOT NULL UNIQUE
);

CREATE TABLE tickets (
  id         SERIAL PRIMARY KEY,
  seat_id    INTEGER NOT NULL UNIQUE REFERENCES seats(id),
  buyer_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

The `UNIQUE` rule on `seat_id` prevents double sales even if two people buy at the same moment. Return 409 when it is violated, as well as when the earlier check finds the seat taken.

## Visual direction

- Three large nodes, few lines, plenty of space
- One idea on screen at a time; only the active part moves or lights up
- Distinct looks for a request, a query, a success, and an error, never by color alone
- Respect the reduced-motion setting by stepping through without animation

## Build order

1. Docker Compose with React, API, and Postgres talking to each other
2. Seat map and working ticket purchase, no diagram
3. Trace recording and `GET /traces/:id`; check the JSON by hand
4. Static three-node diagram
5. Replay animation, captions, and step details
6. Error path, reset button, replay controls, and visual polish

Finish and test each stage before starting the next.

## Before putting it online

- Give each visitor separate data, or reset it on a schedule. Otherwise visitors take each other's seats.
- Use fake data only, and tell visitors not to enter a real name. Traces display SQL and inputs on purpose.
- Add rate limiting and input length limits.
- Never record passwords, connection strings, or environment variables in a trace.

## Later ideas

- View all tickets, or cancel one (reuses the same tracing)
- Add a cache as a fourth node and show requests skipping the database
- Let learners type requests such as "show me a failed purchase"

## Open questions

- Is the ticket shop the right example app?
- Is Node the right choice for the API, or Python?
- What is the project called?
- How much of the code should AI write, and how much by hand?

## First task

Complete stage 1 only: scaffold the repo and get all three services running with `docker compose up`. The React page should show seats loaded from Postgres through the API. Stop there for review.
