"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Minimal typing for the browser Web Speech API (not in the TS DOM lib everywhere). */
interface SpeechResultList {
  length: number;
  [i: number]: { isFinal: boolean; 0: { transcript: string } };
}
interface SpeechRec {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: SpeechResultList }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechCtor = new () => SpeechRec;

function speechCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it from the icon in the address bar, then try again.",
  "service-not-allowed":
    "Microphone access is blocked. Allow it from the icon in the address bar, then try again.",
  "no-speech": "Didn't hear anything. Check your microphone and try again.",
  "audio-capture": "No microphone was found.",
  network: "The browser's speech service couldn't be reached. Check your connection, or type instead.",
};

/** Join a new dictated phrase onto existing text with sensible spacing and capitalisation. */
export function appendDictation(existing: string, phrase: string): string {
  const p = phrase.trim();
  if (!p) return existing;
  const base = existing.replace(/\s+$/, "");
  const startsSentence = base === "" || /[.!?]$/.test(base);
  const next = startsSentence ? p.charAt(0).toUpperCase() + p.slice(1) : p;
  return base ? `${base} ${next}` : next;
}

/**
 * Speech-to-text with the browser's Web Speech API (Chrome, Edge, Safari).
 * Calls `onFinal` with each finished phrase; `interim` shows words as they are recognised.
 */
export function useDictation({ onFinal, lang }: { onFinal: (text: string) => void; lang?: string }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<SpeechRec | null>(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  useEffect(() => {
    setSupported(Boolean(speechCtor()));
    return () => recRef.current?.abort();
  }, []);

  const stop = useCallback(() => recRef.current?.stop(), []);

  const start = useCallback(() => {
    const Ctor = speechCtor();
    if (!Ctor) {
      setError("Voice input isn't supported in this browser. Use Chrome or Edge, or type your answer.");
      return;
    }
    recRef.current?.abort();
    const rec = new Ctor();
    rec.lang = lang ?? process.env.NEXT_PUBLIC_SPEECH_LANG ?? "en-US";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      let pending = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        if (r.isFinal) onFinalRef.current(r[0].transcript);
        else pending += r[0].transcript;
      }
      setInterim(pending);
    };
    rec.onerror = (e) => {
      if (e.error !== "aborted") setError(ERRORS[e.error] ?? "Voice input stopped unexpectedly. Try again.");
    };
    rec.onend = () => {
      setListening(false);
      setInterim("");
    };
    recRef.current = rec;
    setError(null);
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }, [lang]);

  const toggle = useCallback(() => (listening ? stop() : start()), [listening, start, stop]);

  return { supported, listening, interim, error, start, stop, toggle };
}
