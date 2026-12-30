import { useState } from "react";
import type { Purchase, Seat } from "./api";
import Inspector from "./Inspector";
import Shop from "./Shop";
import { loadSteps } from "./trace";
import { useReplay } from "./useReplay";

export default function App() {
  const replay = useReplay();
  const [error, setError] = useState<string | null>(null);

  const [seats, setSeats] = useState<Seat[]>([]);

  async function showPurchase({ sent, received }: Purchase, seatsBefore: Seat[]) {
    try {
      const steps = await loadSteps(sent, received);
      setError(null);
      setSeats(seatsBefore);
      replay.play(steps);
    } catch (err) {
      replay.play([]);
      setError(`Could not load the recording of that click: ${(err as Error).message}`);
    }
  }

  function clearReplay() {
    setError(null);
    replay.play([]);
  }

  return (
    <div className="layout">
      <Shop onPurchase={showPurchase} onReset={clearReplay} />
      <Inspector replay={replay} seats={seats} error={error} />
    </div>
  );
}
