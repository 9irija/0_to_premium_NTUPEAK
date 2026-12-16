"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { X } from "lucide-react";
import { demoLoginAction } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";

type Role = "FRESHER" | "MENTOR" | "ADMIN";

/** Linh's story in ~5 minutes: simulator → judged debrief → evidence pack → readiness gate → Stage C → TFAD & validation. */
export const TOUR_STEPS: { role: Role; path: string; title: string; body: string }[] = [
  {
    role: "FRESHER",
    path: "/fresher",
    title: "1 · Meet Linh",
    body: "Linh joined on 17 Aug 2026. Her readiness was decided by evidence, not time served: viva, simulator scores, evidence packs and real client outcomes. She is now in Stage C3 (Lead).",
  },
  {
    role: "FRESHER",
    path: "/fresher/training",
    title: "2 · Training: security first",
    body: "Every fresher starts with the corporate security induction (8 short lessons and a quiz), which unlocks the viva and the simulator. Then comes a domain track (Automotive, Healthcare, Finance or Retail) with lessons, a glossary, client questions and a knowledge check. Linh did Retail.",
  },
  {
    role: "FRESHER",
    path: "/fresher/simulator",
    title: "3 · The AI Simulator",
    body: "Six synthetic client scenarios across B1 (easy), B2 (scope changes) and B3 (unresponsive). Hidden requirements are revealed only when you ask the right questions. Start one to try it live in mock mode.",
  },
  {
    role: "FRESHER",
    path: "/fresher/simulator/latest/B3",
    title: "4 · A judged debrief",
    body: "Linh's B3 session: 'The report is broken.' Every competency score cites verbatim evidence from her transcript. Deterministic checks show which hidden requirements she found, which AI flaws she caught, and that she escalated before touching production.",
  },
  {
    role: "FRESHER",
    path: "/fresher/evidence",
    title: "5 · Evidence packs",
    body: "Each task produces a structured evidence pack: understanding, clarifications, AI output (logged automatically), verification, changes and risks. An AI assistant flags missing sections, and packs export to PDF or Markdown.",
  },
  {
    role: "FRESHER",
    path: "/fresher/readiness",
    title: "6 · Readiness gate and days to accepted work",
    body: "Live checklist for the next stage, plus the customer-ready definition. Linh took 60 working days to deliver client-accepted work: her C2 co-lead deliverable (failed-delivery photo, with the offline upload bug she found) was accepted with ≤ 2 review rounds.",
  },
  {
    role: "MENTOR",
    path: "/mentor",
    title: "7 · Mentor Minh",
    body: "Minh sees pending reviews (evidence packs, judge disagreements, explain-it flags), at-risk alerts (two consecutive C grades, stalled progress), and who is ready for approval.",
  },
  {
    role: "MENTOR",
    path: "/mentor/demo-linh",
    title: "8 · Approve Customer-Ready",
    body: "All six customer-ready criteria are green, but advancement still needs mentor approval with a comment, which is recorded in the audit log. Minh can also log Stage C tasks here; the working-day count is recomputed automatically.",
  },
  {
    role: "ADMIN",
    path: "/admin",
    title: "9 · Days to accepted work and simulator validation",
    body: "The PM sees working days to first accepted client work per batch against the editable time-based baseline, customer-side quality, the stage funnel, and a Spearman correlation between simulator scores and real-client outcomes, which tests whether the simulator actually predicts customer readiness.",
  },
];

const KEY = "ztp-tour";

/** Some tour paths redirect (e.g. latest debrief, Linh's profile); treat their targets as the same page. */
function onStepPage(stepPath: string, path: string) {
  if (stepPath.includes("/latest/")) return path.endsWith("/debrief");
  if (stepPath === "/mentor/demo-linh") return path.startsWith("/mentor/freshers/");
  return path === stepPath;
}

export function Tour({ role }: { role: Role | null }) {
  const [step, setStep] = useState<number | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    const saved = window.localStorage.getItem(KEY);
    if (saved !== null) setStep(Number(saved));
    const onEvent = (e: Event) => {
      if ((e as CustomEvent).detail === "start") go(0);
    };
    window.addEventListener("ztp:tour", onEvent);
    return () => window.removeEventListener("ztp:tour", onEvent);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  function go(n: number) {
    const s = TOUR_STEPS[n];
    if (!s) return close();
    window.localStorage.setItem(KEY, String(n));
    setStep(n);
    if (role !== s.role)
      start(async () => {
        const res = await demoLoginAction(s.role, s.path);
        if (res?.error) window.alert(res.error);
      });
    else router.push(s.path);
  }

  function close() {
    window.localStorage.removeItem(KEY);
    setStep(null);
  }

  if (step === null || path === "/login") return null;
  const s = TOUR_STEPS[step];
  if (!s) return null;
  return (
    <aside
      aria-label="Guided tour"
      aria-live="polite"
      className="no-print fixed bottom-4 right-4 z-50 w-[min(26rem,calc(100vw-2rem))] rounded-xl border border-line bg-white p-4 shadow-xl"
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold">{s.title}</p>
        <button
          onClick={close}
          aria-label="Close tour"
          className="rounded p-1 text-ink-muted hover:bg-canvas"
        >
          <X className="size-4" />
        </button>
      </div>
      <p className="mt-2 text-sm text-ink-muted">{s.body}</p>
      <div className="mt-3 flex items-center justify-between">
        <span className="text-xs text-ink-muted">
          Step {step + 1} of {TOUR_STEPS.length}
        </span>
        <div className="flex gap-2">
          {step > 0 && (
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => go(step - 1)}>
              Back
            </Button>
          )}
          {!onStepPage(s.path, path) ? (
            <Button size="sm" disabled={pending} onClick={() => go(step)}>
              Show me
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={pending}
              onClick={() => (step + 1 < TOUR_STEPS.length ? go(step + 1) : close())}
            >
              {step + 1 < TOUR_STEPS.length ? "Next" : "Finish"}
            </Button>
          )}
        </div>
      </div>
    </aside>
  );
}
