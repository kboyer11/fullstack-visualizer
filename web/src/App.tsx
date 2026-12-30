import { useEffect, useState, type FormEvent } from "react";

type Seat = { id: number; label: string; taken: boolean };

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; seats: Seat[] };

// "A1" -> "A". Groups seats into rows for the map.
function rowOf(seat: Seat) {
  return seat.label.replace(/\d+$/, "");
}

async function fetchSeats(): Promise<Seat[]> {
  const res = await fetch("/api/seats");
  if (!res.ok) throw new Error(`API returned ${res.status}`);
  return res.json();
}

async function buyTicket(seatId: number, buyerName: string): Promise<void> {
  const res = await fetch("/api/tickets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ seatId, buyerName }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error ?? `API returned ${res.status}`);
  }
}

export default function App() {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [buyerName, setBuyerName] = useState("");
  const [buying, setBuying] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchSeats()
      .then((seats) => !cancelled && setState({ status: "ready", seats }))
      .catch((err: Error) => !cancelled && setState({ status: "error", message: err.message }));
    return () => {
      cancelled = true;
    };
  }, []);

  // A seat that turned out to be taken no longer counts as selected.
  const selected =
    state.status === "ready"
      ? state.seats.find((seat) => seat.id === selectedId && !seat.taken)
      : undefined;

  function selectSeat(id: number) {
    setSelectedId(id === selectedId ? null : id);
    setResult(null);
  }

  async function handleBuy(event: FormEvent) {
    event.preventDefault();
    if (!selected || buying) return;
    setBuying(true);
    setResult(null);
    try {
      await buyTicket(selected.id, buyerName);
      setResult({ ok: true, message: `Seat ${selected.label} is yours.` });
    } catch (err) {
      setResult({ ok: false, message: `Could not buy the ticket: ${(err as Error).message}` });
    }
    // Reload after a failure too: the seat may have just been sold to someone else.
    try {
      setState({ status: "ready", seats: await fetchSeats() });
    } catch (err) {
      setState({ status: "error", message: (err as Error).message });
    }
    setBuying(false);
  }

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
      {state.status === "ready" && (
        <>
          <SeatMap
            seats={state.seats}
            selectedId={selected?.id}
            disabled={buying}
            onSelect={selectSeat}
          />
          <form className="buy" onSubmit={handleBuy}>
            <label htmlFor="buyer-name">Name on ticket</label>
            <div className="buy-row">
              <input
                id="buyer-name"
                value={buyerName}
                onChange={(event) => setBuyerName(event.target.value)}
                maxLength={50}
                placeholder="A made-up name is fine"
                autoComplete="off"
              />
              <button type="submit" disabled={!selected || !buyerName.trim() || buying}>
                {buying ? "Buying…" : selected ? `Buy seat ${selected.label}` : "Select a seat"}
              </button>
            </div>
          </form>
        </>
      )}
      <p className={result?.ok === false ? "note error" : "note success"} role="status">
        {result?.message}
      </p>
    </main>
  );
}

type SeatMapProps = {
  seats: Seat[];
  selectedId: number | undefined;
  disabled: boolean;
  onSelect: (id: number) => void;
};

function SeatMap({ seats, selectedId, disabled, onSelect }: SeatMapProps) {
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
              type="button"
              className={seat.taken ? "seat taken" : "seat"}
              disabled={seat.taken || disabled}
              aria-pressed={seat.id === selectedId}
              onClick={() => onSelect(seat.id)}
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
