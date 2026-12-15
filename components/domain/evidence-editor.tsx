"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { checkPackAction, savePackAction, submitPackAction } from "@/lib/actions/evidence";
import { PACK_SECTIONS, type PackContent, type PackFlag } from "@/lib/domain/evidence-pack";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";

export function EvidenceEditor({
  packId,
  editable,
  initial,
  flags: initialFlags,
  aiLog,
}: {
  packId: string;
  editable: boolean;
  initial: PackContent;
  flags: PackFlag[];
  aiLog: { source: string; prompt: string; output: string }[];
}) {
  const [content, setContent] = useState<PackContent>(initial);
  const [flags, setFlags] = useState<PackFlag[]>(initialFlags);
  const [msg, setMsg] = useState<{ tone: "good" | "bad" | "info"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  const run = (kind: "save" | "check" | "submit") =>
    start(async () => {
      setMsg(null);
      if (kind === "save") {
        const r = await savePackAction(packId, content);
        setMsg(r.ok ? { tone: "good", text: "Saved." } : { tone: "bad", text: r.error });
      } else if (kind === "check") {
        const r = await checkPackAction(packId, content);
        if (r.ok) {
          setFlags(r.data);
          setMsg({
            tone: r.data.length ? "info" : "good",
            text: r.data.length
              ? `The AI assistant flagged ${r.data.length} section(s).`
              : "No issues found. Ready to submit.",
          });
        } else setMsg({ tone: "bad", text: r.error });
      } else {
        const r = await submitPackAction(packId, content);
        if (r && !r.ok) setMsg({ tone: "bad", text: r.error });
      }
      router.refresh();
    });

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col gap-4">
        {PACK_SECTIONS.map((s) => {
          const f = flags.filter((x) => x.section === s.key);
          return (
            <Card key={s.key}>
              <CardHeader className="pb-2">
                <CardTitle>
                  <label htmlFor={`sec-${s.key}`}>{s.label}</label>
                </CardTitle>
                <CardDescription>{s.hint}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {editable ? (
                  <Textarea
                    id={`sec-${s.key}`}
                    value={content[s.key]}
                    onChange={(e) => setContent({ ...content, [s.key]: e.target.value })}
                    className="min-h-28"
                    data-testid={`pack-${s.key}`}
                  />
                ) : (
                  <p id={`sec-${s.key}`} className="whitespace-pre-wrap text-sm">
                    {content[s.key] || <span className="text-ink-muted">(empty)</span>}
                  </p>
                )}
                {f.map((x, i) => (
                  <Alert key={i} tone="warn">
                    {x.issue}
                  </Alert>
                ))}
              </CardContent>
            </Card>
          );
        })}
      </div>
      <div className="flex flex-col gap-4">
        {editable && (
          <Card className="lg:sticky lg:top-20">
            <CardHeader>
              <CardTitle>Submit for mentor review</CardTitle>
              <CardDescription>
                Ask the AI assistant to flag missing or thin sections first. If you used AI, submitting starts
                an explain-it check.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <Button variant="secondary" disabled={pending} onClick={() => run("save")}>
                Save draft
              </Button>
              <Button
                variant="secondary"
                disabled={pending}
                onClick={() => run("check")}
                data-testid="pack-check"
              >
                Check with AI assistant
              </Button>
              <Button disabled={pending} onClick={() => run("submit")} data-testid="pack-submit">
                Submit
              </Button>
              {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>AI prompts and outputs (logged automatically)</CardTitle>
          </CardHeader>
          <CardContent>
            {aiLog.length === 0 ? (
              <p className="text-sm text-ink-muted">
                Nothing logged automatically for this pack. Describe AI use in the section above.
              </p>
            ) : (
              <ul className="flex flex-col gap-3 text-sm">
                {aiLog.map((l, i) => (
                  <li key={i} className="rounded-md border border-line p-2">
                    <p className="text-xs font-semibold text-ink-muted">{l.source}</p>
                    <p className="mt-1">
                      <span className="font-medium">Prompt:</span> {l.prompt}
                    </p>
                    <details className="mt-1">
                      <summary className="cursor-pointer text-xs text-brand-600">Output</summary>
                      <pre className="mt-1 max-h-60 overflow-auto whitespace-pre-wrap rounded bg-canvas p-2 font-mono text-xs">
                        {l.output}
                      </pre>
                    </details>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
