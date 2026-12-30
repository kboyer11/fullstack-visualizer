# Full-Stack Visualizer

A demo ticket shop that shows its own internals. You use the app on one side, and a diagram on the other replays what the browser, API, and database did for each click.

The replay uses steps recorded from your actual request: the real SQL, rows, status codes, and timings. Buy a taken seat to see where it gets rejected.

## Architecture tour

Open the tour from the diagram and press → and ← to move through it. It covers a load balancer, cache, queue, read replica, and sharding, then runs them all together.

Each chapter sends real requests to real services: Nginx, three API servers, Redis, a worker, and three Postgres databases. They are separate from the shop's data. The outage in the load balancer chapter is simulated by one server answering 503.

## Limits

Built to run locally. It has no login, rate limiting, or separate data per visitor.

## Run

```sh
docker compose up
```

Open http://localhost:5173. Requires Docker. After pulling changes, run `docker compose up --build`.

## Stack

React + Vite, React Flow, Express + TypeScript, PostgreSQL, Redis, Nginx.
