import { useEffect, useState, type FormEvent } from "react";
import { buyTicket, fetchSeats, resetTickets, type Purchase, type Seat } from "./api";

type LoadState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; seats: Seat[] };

// "A1" -> "A". Groups seats into rows for the map.
function rowOf(seat: Seat) {
  return seat.label.replace(/\d+$/, "");
}

type ShopProps = {
  onPurchase: (purchase: Purchase, seats: Seat[]) => void; // seats as they were before buying
  onReset: () => void;
};

export default function Shop({ onPurchase, onReset }: ShopProps) {
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [buyerName, setBuyerName] = useState("");
  const [busy, setBusy] = useState(false);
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

  // Taken seats can be selected too, to show how the API refuses the sale.
  const selected =
    state.status === "ready" ? state.seats.find((seat) => seat.id === selectedId) : undefined;

  function selectSeat(id: number) {
    setSelectedId(id === selectedId ? null : id);
    setResult(null);
  }

  async function handleBuy(event: FormEvent) {
    event.preventDefault();
    if (state.status !== "ready" || !selected || busy) return;
    setBusy(true);
    setResult(null);
    try {
      const purchase = await buyTicket(selected.id, buyerName);
      setResult(
        purchase.error
          ? { ok: false, message: `Could not buy the ticket: ${purchase.error}` }
          : { ok: true, message: `Seat ${selected.label} is yours.` },
      );
      onPurchase(purchase, state.seats);
    } catch (err) {
      setResult({ ok: false, message: `Could not buy the ticket: ${(err as Error).message}` });
    }
    // Reload after a failure too: the seat may have just been sold to someone else.
    await reloadSeats();
    setSelectedId(null);
    setBusy(false);
  }

  async function handleReset() {
    setBusy(true);
    setSelectedId(null);
    try {
      await resetTickets();
      setResult({ ok: true, message: "All seats are free again." });
      onReset();
    } catch (err) {
      setResult({ ok: false, message: `Could not reset the seats: ${(err as Error).message}` });
    }
    await reloadSeats();
    setBusy(false);
  }

  async function reloadSeats() {
    try {
      setState({ status: "ready", seats: await fetchSeats() });
    } catch (err) {
      setState({ status: "error", message: (err as Error).message });
    }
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
            disabled={busy}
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
              <button type="submit" disabled={!selected || !buyerName.trim() || busy}>
                {buttonLabel(selected)}
              </button>
            </div>
          </form>
        </>
      )}
      <p className={result?.ok === false ? "note error" : "note success"} role="status">
        {result?.message}
      </p>
      {state.status === "ready" && (
        <button type="button" className="reset" onClick={handleReset} disabled={busy}>
          Reset all seats
        </button>
      )}
    </main>
  );
}

function buttonLabel(selected: Seat | undefined) {
  if (!selected) return "Select a seat";
  return selected.taken ? `Try taken seat ${selected.label}` : `Buy seat ${selected.label}`;
}

type SeatMapProps = {
  seats: Seat[];
  selectedId: number | undefined;
  disabled: boolean;
  onSelect: (id: number) => void;
};

function SeatMap({ seats, selectedId, disabled, onSelect }: SeatMapProps) {
  const available = seats.filter((seat) => !seat.taken).length;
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
              disabled={disabled}
              aria-pressed={seat.id === selectedId}
              onClick={() => onSelect(seat.id)}
              aria-label={`Seat ${seat.label}${seat.taken ? ", taken" : ", available"}`}
            >
              {seat.label.slice(row.length)}
            </button>
          ))}
        </div>
      ))}
      <p className="note">
        {available} of {seats.length} seats available.
        {available < seats.length && " Try a taken one to see it refused."}
      </p>
    </div>
  );
}
