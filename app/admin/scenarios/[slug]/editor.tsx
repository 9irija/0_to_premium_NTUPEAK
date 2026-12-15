"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveScenarioAction } from "@/lib/actions/admin";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";

export function ScenarioEditor({ slug, initial }: { slug: string; initial: string }) {
  const [json, setJson] = useState(initial);
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="scenario-json" className="text-sm font-medium">
        Scenario definition (JSON)
      </label>
      <textarea
        id="scenario-json"
        value={json}
        onChange={(e) => setJson(e.target.value)}
        spellCheck={false}
        className="min-h-[600px] w-full rounded-lg border border-line bg-white p-3 font-mono text-xs leading-5"
      />
      <div className="flex gap-2">
        <Button
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await saveScenarioAction(slug, json);
              setMsg(
                r.ok
                  ? { tone: "good", text: `Saved as version ${r.data.version}.` }
                  : { tone: "bad", text: r.error },
              );
              router.refresh();
            })
          }
        >
          Validate and save new version
        </Button>
        <Button variant="secondary" disabled={pending} onClick={() => setJson(initial)}>
          Reset
        </Button>
      </div>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
    </div>
  );
}
