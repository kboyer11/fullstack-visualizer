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
  const total = steps.at(-1)?.durationMs;

  return (
    <section ref={section} className="inspector" aria-labelledby="inspector-title">
      <p className="eyebrow">Behind the click</p>
      <h2 id="inspector-title">How the parts work together</h2>
      <Diagram replay={replay} seats={seats} />

      <div className={step?.status === "error" ? "caption error" : "caption"} aria-live="polite">
        {caption ? (
          <>
            <p className="caption-title">
              {index + 1}. {caption.title}
            </p>
            <p>{caption.text}</p>
          </>
        ) : (
          <p>{error ?? "Buy a ticket to see what happens behind the click."}</p>
        )}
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
          <p className="note speed">
            Slowed down so you can follow it. The real request took {total} ms.
          </p>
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
                    {captionFor(s).title}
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
