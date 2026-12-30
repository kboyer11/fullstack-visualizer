import { useCallback, useEffect, useState } from "react";
import type { Step } from "./trace";

// How long each step stays on screen, so its caption can be read.
const STEP_MS = 3500;

type State = {
  steps: Step[];
  index: number;
  playing: boolean;
  paused: boolean; // stopped by the user partway through a step
  run: number; // changes whenever a step is shown, so its animation restarts
};

export function useReplay() {
  const [state, setState] = useState<State>({ steps: [], index: 0, playing: false, paused: false, run: 0 });
  const { steps, index, playing, paused, run } = state;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      setState((s) =>
        s.index >= s.steps.length - 1
          ? { ...s, playing: false }
          : { ...s, index: s.index + 1, run: s.run + 1 },
      );
    }, STEP_MS);
    return () => clearTimeout(timer);
  }, [playing, run]);

  const play = useCallback(
    (next: Step[]) =>
      setState((s) => ({
        steps: next,
        index: 0,
        playing: next.length > 0,
        paused: false,
        run: s.run + 1,
      })),
    [],
  );
  const goTo = useCallback(
    (next: number) =>
      setState((s) => ({ ...s, index: next, playing: false, paused: false, run: s.run + 1 })),
    [],
  );

  const pause = useCallback(() => setState((s) => ({ ...s, playing: false, paused: true })), []);
  const resume = useCallback(() => setState((s) => ({ ...s, playing: true, paused: false })), []);

  const step = steps[index] as Step | undefined;
  return { steps, index, playing, paused, run, step, play, goTo, pause, resume };
}

export type Replay = ReturnType<typeof useReplay>;
