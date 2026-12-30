import { useEffect, useRef } from "react";
import type { Seat } from "./api";
import { captionFor } from "./captions";
import Diagram from "./Diagram";
import StepDetails from "./StepDetails";
import type { Replay } from "./useReplay";

type InspectorProps = { replay: Replay; seats: Seat[]; error: string | null };

export default function Inspector({ replay, seats, error }: InspectorProps) {
  const { steps, index, step } = replay;
  const section = useRef<HTMLElement>(null);

  // On narrow screens the diagram sits below the shop, so bring it into view.
  useEffect(() => {
    if (steps.length === 0) return;
    if (!window.matchMedia("(max-width: 1450px)").matches) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  }, [steps]);

  const caption = step && captionFor(step);
  const atEnd = index >= steps.length - 1;

  // Left and right arrow keys step through the replay, except while typing a name.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "ArrowRight" && !atEnd) replay.goTo(index + 1);
      else if (event.key === "ArrowLeft" && index > 0) replay.goTo(index - 1);
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [replay.goTo, index, atEnd]);

  return (
    <section ref={section} className="inspector" aria-labelledby="inspector-title">
      <div className="inspector-head">
        <h2 id="inspector-title">How the parts work together</h2>
        <a href="#tour">Architecture tour</a>
      </div>
      <Diagram replay={replay} seats={seats} />

      <div className={step?.status === "error" ? "caption error" : "caption"} aria-live="polite">
        {caption
          ? `${index + 1}. ${caption}`
          : (error ?? "Buy a ticket to see what happens behind the click.")}
      </div>

      {step && (
        <>
          <div className="controls" role="group" aria-label="Replay controls">
            <button type="button" onClick={() => replay.goTo(index - 1)} disabled={index === 0}>
              Back
            </button>
            {replay.playing ? (
              <button type="button" onClick={replay.pause}>
                Pause
              </button>
            ) : (
              <button type="button" onClick={replay.resume} disabled={atEnd}>
                Play
              </button>
            )}
            <button type="button" onClick={() => replay.goTo(index + 1)} disabled={atEnd}>
              Next
            </button>
            <button type="button" onClick={() => replay.play(steps)}>
              Replay
            </button>
          </div>
          <div className="steps">
            <ol>
              {steps.map((s, i) => (
                <li key={s.seq}>
                  <button
                    type="button"
                    aria-current={i === index ? "step" : undefined}
                    onClick={() => replay.goTo(i)}
                  >
                    {i + 1}. {s.status === "error" && "✕ "}
                    {captionFor(s)}
                  </button>
                </li>
              ))}
            </ol>
            <StepDetails step={step} />
          </div>
        </>
      )}
    </section>
  );
}
