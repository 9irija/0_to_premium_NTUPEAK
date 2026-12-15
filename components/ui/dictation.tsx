"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Volume2 } from "lucide-react";
import { appendDictation, useDictation } from "@/lib/hooks/use-dictation";
import { cn } from "@/lib/utils";

const VOICE_ON = process.env.NEXT_PUBLIC_FEATURE_VOICE === "true";

/**
 * "Speak your answer" control for any text box. Finished phrases are appended to the current text,
 * so freshers can mix speaking and typing, and edit the transcript before submitting.
 */
export function DictationButton({
  value,
  onChange,
  disabled,
  label = "Speak your answer",
  showPrivacyNote = false,
  testId,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
  label?: string;
  showPrivacyNote?: boolean;
  testId?: string;
}) {
  const latest = useRef(value);
  latest.current = value;
  const d = useDictation({ onFinal: (phrase) => onChange(appendDictation(latest.current, phrase)) });
  if (!VOICE_ON) return null;

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={d.toggle}
          disabled={disabled}
          aria-pressed={d.listening}
          data-testid={testId}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50",
            d.listening
              ? "border-bad/30 bg-bad-bg text-bad"
              : "border-line bg-white text-ink hover:bg-canvas",
          )}
        >
          {d.listening ? (
            <>
              <span className="relative flex size-2.5" aria-hidden>
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-bad opacity-60" />
                <span className="relative inline-flex size-2.5 rounded-full bg-bad" />
              </span>
              <Square className="size-3.5" aria-hidden /> Stop listening
            </>
          ) : (
            <>
              <Mic className="size-4" aria-hidden /> {label}
            </>
          )}
        </button>
        {d.listening && (
          <span className="text-xs text-ink-muted" aria-live="polite">
            Listening… speak naturally, then press stop. You can edit the text before submitting.
          </span>
        )}
      </div>
      {d.interim && (
        <p className="text-sm italic text-ink-muted" aria-live="polite">
          {d.interim}
        </p>
      )}
      {d.error && (
        <p className="text-xs text-bad" role="alert">
          {d.error}
        </p>
      )}
      {showPrivacyNote && !d.error && (
        <p className="text-xs text-ink-muted">
          Dictation uses your browser&apos;s speech service (in Chrome, audio is processed by Google). Fine
          for practice; never dictate real customer data.
        </p>
      )}
    </div>
  );
}

/** Reads a piece of text aloud (e.g. the viva question), for an oral-exam feel. */
export function SpeakTextButton({ text, label = "Read aloud" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => {
    setOk(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);
  if (!VOICE_ON || !ok) return null;
  return (
    <button
      type="button"
      className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
      onClick={() => {
        const s = window.speechSynthesis;
        if (speaking) {
          s.cancel();
          setSpeaking(false);
          return;
        }
        s.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.lang = "en-US";
        u.rate = 0.95;
        u.onend = () => setSpeaking(false);
        setSpeaking(true);
        s.speak(u);
      }}
    >
      <Volume2 className="size-3.5" aria-hidden /> {speaking ? "Stop" : label}
    </button>
  );
}
