# Full-Stack Visualizer

A learning site: use a small, real full-stack app (a demo ticket shop) and watch the browser, API, and database work together. See [HANDOFF.md](HANDOFF.md) for the full plan.

**Status:** stage 1 of 6. Three services run, and the page shows seats loaded from Postgres through the API.

## Run it

Requires Docker.

```sh
docker compose up
```

| What | Where |
|---|---|
| Web app (React + Vite) | http://localhost:5173 |
| API (Express), direct | http://localhost:3001/seats |
| Postgres | `docker compose exec db psql -U app -d tickets` |

The browser calls `/api/...`, and Vite forwards it to the API container. Edits under `api/src` and `web/src` reload automatically.

To wipe the database and re-run `db/init.sql`:

```sh
docker compose down -v
docker compose up
```

## Layout

```
api/    Express + TypeScript API (pg for Postgres)
web/    React + TypeScript (Vite)
db/     init.sql: schema and the 32 seed seats
```
