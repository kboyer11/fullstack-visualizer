-- Runs once in each tour database, when its volume is first created.
CREATE TABLE tickets (
  id         SERIAL PRIMARY KEY,
  run        TEXT NOT NULL,
  seat       TEXT NOT NULL,
  buyer      TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX tickets_run ON tickets (run);
