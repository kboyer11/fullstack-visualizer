import { useEffect, useState } from "react";

type Seat = { id: number; label: string; taken: boolean };

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; seats: Seat[] };

// "A1" -> "A". Groups seats into rows for the map.
function rowOf(seat: Seat) {
  return seat.label.replace(/\d+$/, "");
}

export default function App() {
  const [state, setState] = useState<LoadState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/seats")
      .then((res) => {
        if (!res.ok) throw new Error(`API returned ${res.status}`);
        return res.json() as Promise<Seat[]>;
      })
      .then((seats) => !cancelled && setState({ status: "ready", seats }))
      .catch((err: Error) => !cancelled && setState({ status: "error", message: err.message }));
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="shop">
      <header>
        <p className="eyebrow">Demo ticket shop</p>
        <h1>The Evening Show</h1>
      </header>

      <div className="stage">Stage</div>

      {state.status === "loading" && <p className="note">Loading seats…</p>}
      {state.status === "error" && (
        <p className="note error" role="alert">
          Could not load seats: {state.message}
        </p>
      )}
      {state.status === "ready" && <SeatMap seats={state.seats} />}
    </main>
  );
}

function SeatMap({ seats }: { seats: Seat[] }) {
  const rows = new Map<string, Seat[]>();
  for (const seat of seats) {
    const row = rowOf(seat);
    rows.set(row, [...(rows.get(row) ?? []), seat]);
  }

  return (
    <div className="seat-map" aria-label="Seat map">
      {[...rows].map(([row, rowSeats]) => (
        <div className="seat-row" key={row}>
          <span className="row-label">{row}</span>
          {rowSeats.map((seat) => (
            <button
              key={seat.id}
              className={seat.taken ? "seat taken" : "seat"}
              disabled // buying arrives in stage 2
              aria-label={`Seat ${seat.label}${seat.taken ? ", taken" : ", available"}`}
            >
              {seat.label.slice(row.length)}
            </button>
          ))}
        </div>
      ))}
      <p className="note">{seats.filter((s) => !s.taken).length} of {seats.length} seats available</p>
    </div>
  );
}
