-- Runs once, when the database volume is first created.
-- To re-run it: docker compose down -v && docker compose up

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

-- 4 rows (A-D) x 8 seats = 32 seats: A1..A8, B1..B8, ...
INSERT INTO seats (label)
SELECT r || n
FROM unnest(ARRAY['A', 'B', 'C', 'D']) AS r,
     generate_series(1, 8) AS n
ORDER BY r, n;
