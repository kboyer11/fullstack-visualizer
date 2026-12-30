import { useCallback, useEffect, useRef, useState } from "react";
import { CHAPTERS } from "./chapters";
import type { Beat } from "./story";
import "../diagram.css";
import "./tour.css";
import TourDiagram from "./TourDiagram";

type Result = { beats: Beat[] } | { error: string };
type Position = { chapter: number; beat: number; press: number };

const LAST_BEAT = Number.MAX_SAFE_INTEGER;

export default function Tour({ onExit }: { onExit: () => void }) {
  const [position, setPosition] = useState<Position>({ chapter: 0, beat: 0, press: 0 });
  const [results, setResults] = useState<Record<number, Result>>({});
  const { chapter: chapterNo, press } = position;
  const chapter = CHAPTERS[chapterNo];
  const result = results[chapterNo];
  const beats = result && "beats" in result ? result.beats : null;
  const beatNo = beats ? Math.min(position.beat, beats.length - 1) : 0;
  const beat = beats?.[beatNo];

  const move = useCallback(
    (to: { chapter: number; beat: number }) => setPosition((p) => ({ ...to, press: p.press + 1 })),
    [],
  );

  // Entering a chapter sends its requests for real. Coming back shows the same run.
  useEffect(() => {
    if (result) return;
    let cancelled = false;
    chapter
      .play()
      .then((played): Result => ({ beats: played }))
      .catch((err: Error): Result => ({ error: err.message }))
      .then((next) => !cancelled && setResults((all) => ({ ...all, [chapterNo]: next })));
    return () => {
      cancelled = true;
    };
  }, [chapter, chapterNo, result]);

  const atStart = chapterNo === 0 && beatNo === 0;
  const atEnd = chapterNo === CHAPTERS.length - 1 && beats !== null && beatNo === beats.length - 1;

  const next = useCallback(() => {
    if (!result || atEnd) return;
    if (beats && beatNo < beats.length - 1) move({ chapter: chapterNo, beat: beatNo + 1 });
    else if (chapterNo < CHAPTERS.length - 1) move({ chapter: chapterNo + 1, beat: 0 });
  }, [result, beats, beatNo, chapterNo, atEnd, move]);

  const back = useCallback(() => {
    if (beatNo > 0) move({ chapter: chapterNo, beat: beatNo - 1 });
    else if (chapterNo > 0) move({ chapter: chapterNo - 1, beat: LAST_BEAT });
  }, [beatNo, chapterNo, move]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.key === "ArrowRight") next();
      else if (event.key === "ArrowLeft") back();
      else if (event.key === "Escape") onExit();
      else return;
      event.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, back, onExit]);

  const currentTab = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    currentTab.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [chapterNo]);

  function runAgain() {
    setResults(({ [chapterNo]: _, ...others }) => others);
    move({ chapter: chapterNo, beat: 0 });
  }

  return (
    <main className="tour">
      <nav aria-label="Chapters">
        {CHAPTERS.map(({ name }, i) => (
          <button
            key={name}
            ref={i === chapterNo ? currentTab : undefined}
            type="button"
            aria-current={i === chapterNo ? "step" : undefined}
            onClick={() => move({ chapter: i, beat: 0 })}
          >
            {name}
          </button>
        ))}
      </nav>

      <h1 aria-live="polite">
        {beat?.title ?? (result && "error" in result ? "This chapter could not run" : chapter.name)}
      </h1>

      {beat ? (
        <TourDiagram
          chapter={chapter}
          beats={beats!}
          index={beatNo}
          playId={`${chapterNo}-${beatNo}-${press}`}
        />
      ) : (
        <p className="tour-message" role="status">
          {result && "error" in result
            ? `${result.error}. Start the services with docker compose up --build, then run it again.`
            : "Sending real requests…"}
        </p>
      )}

      <footer>
        <button type="button" onClick={back} disabled={atStart} aria-label="Back">
          ←
        </button>
        <button type="button" onClick={next} disabled={!result || atEnd} aria-label="Next">
          →
        </button>
        <span>{beats && `${beatNo + 1} / ${beats.length}`}</span>
        <button type="button" className="quiet" onClick={runAgain} disabled={!result}>
          Run again
        </button>
        <button type="button" className="quiet" onClick={onExit}>
          Exit
        </button>
      </footer>
    </main>
  );
}
