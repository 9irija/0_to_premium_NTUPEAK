"use client";

import { useTransition } from "react";
import { demoLoginAction } from "@/lib/actions/auth";

type Role = "FRESHER" | "MENTOR" | "ADMIN";

export function DemoBanner({ role }: { role: Role | null }) {
  const [pending, start] = useTransition();
  return (
    <div className="no-print bg-ink text-white" role="region" aria-label="Demo mode">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1.5 text-xs">
        <span className="font-semibold uppercase tracking-wide text-[#ffd27a]">Demo mode</span>
        <span className="text-white/80">Synthetic data only, no real customer data.</span>
        <span className="ml-auto flex items-center gap-1">
          <span className="text-white/70">Switch role:</span>
          {(["FRESHER", "MENTOR", "ADMIN"] as Role[]).map((r) => (
            <button
              key={r}
              disabled={pending || r === role}
              onClick={() =>
                start(async () => {
                  const res = await demoLoginAction(r);
                  if (res?.error) window.alert(res.error);
                })
              }
              className="rounded px-2 py-0.5 hover:bg-white/15 disabled:bg-white/20 disabled:font-semibold"
            >
              {r === "FRESHER" ? "Linh" : r === "MENTOR" ? "Minh" : "Admin"}
            </button>
          ))}
          <button
            onClick={() => window.dispatchEvent(new CustomEvent("ztp:tour", { detail: "start" }))}
            className="ml-2 rounded bg-[#ffd27a] px-2 py-0.5 font-semibold text-ink hover:opacity-90"
          >
            ▶ 5-minute tour
          </button>
        </span>
      </div>
    </div>
  );
}
