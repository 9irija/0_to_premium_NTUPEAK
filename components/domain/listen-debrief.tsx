"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, Square, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type State = "idle" | "playing" | "paused";

/** Reads the debrief aloud with the browser's speech synthesis (no API cost, works offline). */
export function ListenDebrief({ parts }: { parts: string[] }) {
  const [state, setState] = useState<State>("idle");
  const [index, setIndex] = useState(0);
  const [supported, setSupported] = useState(true);
  const cancelled = useRef(false);

  useEffect(() => {
    setSupported(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      cancelled.current = true;
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  if (!supported || parts.length === 0) return null;

  const speakFrom = (i: number) => {
    const synth = window.speechSynthesis;
    synth.cancel();
    cancelled.current = false;
    const next = (k: number) => {
      if (cancelled.current) return;
      if (k >= parts.length) {
        setState("idle");
        setIndex(0);
        return;
      }
      setIndex(k);
      const u = new SpeechSynthesisUtterance(parts[k]);
      u.lang = "en-US";
      u.rate = 0.95;
      u.onend = () => next(k + 1);
      u.onerror = () => setState("idle");
      synth.speak(u);
    };
    setState("playing");
    next(i);
  };

  const stop = () => {
    cancelled.current = true;
    window.speechSynthesis.cancel();
    setState("idle");
    setIndex(0);
  };

  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-3"
      aria-live="polite"
    >
      <Volume2 className="size-4 text-brand-600" aria-hidden />
      <span className="text-sm font-medium">Listen to your debrief</span>
      {state === "idle" && (
        <Button size="sm" variant="secondary" onClick={() => speakFrom(0)} data-testid="listen-debrief">
          <Play className="size-3.5" aria-hidden /> Play
        </Button>
      )}
      {state === "playing" && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            window.speechSynthesis.pause();
            setState("paused");
          }}
        >
          <Pause className="size-3.5" aria-hidden /> Pause
        </Button>
      )}
      {state === "paused" && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => {
            window.speechSynthesis.resume();
            setState("playing");
          }}
        >
          <Play className="size-3.5" aria-hidden /> Resume
        </Button>
      )}
      {state !== "idle" && (
        <>
          <Button size="sm" variant="ghost" onClick={stop}>
            <Square className="size-3.5" aria-hidden /> Stop
          </Button>
          <span className="text-xs text-ink-muted tabular-nums">
            Part {index + 1} of {parts.length}
          </span>
        </>
      )}
      <span className="basis-full text-xs text-ink-muted">
        A short spoken summary: score, strongest and weakest areas, what you missed and the key lessons. Uses
        your browser&apos;s voice, so it works best in Chrome or Edge.
      </span>
    </div>
  );
}
