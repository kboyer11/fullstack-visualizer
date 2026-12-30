import { useState } from "react";
import type { Purchase } from "./api";
import Inspector from "./Inspector";
import Shop from "./Shop";
import { loadSteps } from "./trace";
import { useReplay } from "./useReplay";

export default function App() {
  const replay = useReplay();
  const [error, setError] = useState<string | null>(null);

  async function showPurchase({ sent, received }: Purchase) {
    try {
      const steps = await loadSteps(sent, received);
      setError(null);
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
      <Inspector replay={replay} error={error} />
    </div>
  );
}
