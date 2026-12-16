"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { approveStageAction, logTaskAction } from "@/lib/actions/mentor";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";

export function ApproveForm({
  fresherId,
  allMet,
  next,
}: {
  fresherId: string;
  allMet: boolean;
  next: string;
}) {
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="flex flex-col gap-2 rounded-lg border border-line p-3"
      onSubmit={(e) => {
        e.preventDefault();
        // Read from the form (uncontrolled) so text typed before hydration is never lost.
        const form = e.currentTarget;
        const comment = String(new FormData(form).get("comment") ?? "").trim();
        if (comment.length < 5) {
          setMsg({ tone: "bad", text: "Add a short comment explaining your decision." });
          return;
        }
        start(async () => {
          const r = await approveStageAction(fresherId, comment);
          setMsg(
            r.ok
              ? { tone: "good", text: `Approved: now ${r.data.replace("_", " ")}.` }
              : { tone: "bad", text: r.error },
          );
          if (r.ok) form.reset();
          router.refresh();
        });
      }}
    >
      <label htmlFor="approve-comment" className="text-sm font-medium">
        Mentor approval to advance to {next.replace("_", " ")}
      </label>
      <Textarea
        id="approve-comment"
        name="comment"
        required
        minLength={5}
        placeholder="Why you're confident in this step (recorded in the audit log)"
        className="min-h-16"
        disabled={!allMet}
        data-testid="approve-comment"
      />
      <Button type="submit" disabled={!allMet || pending} data-testid="approve-submit">
        {allMet ? `Approve advancement to ${next.replace("_", " ")}` : "Criteria not met yet"}
      </Button>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
    </form>
  );
}

type TaskJson = Record<
  string,
  {
    type: string;
    title: string;
    client: string;
    startDate: string;
    deliveredDate: string;
    reviewRounds: number;
    majorDefectsPre: number;
    minorDefectsPre: number;
    majorDefectsPost: number;
    minorDefectsPost: number;
    accepted: boolean;
    firstPassAccepted: boolean;
    clientFeedbackScore: number | null;
    clientFeedbackComment: string | null;
    moreWorkGiven: boolean;
  }
>;

const EMPTY = {
  type: "SHADOW",
  title: "",
  client: "",
  startDate: new Date().toISOString().slice(0, 10),
  deliveredDate: "",
  reviewRounds: 0,
  majorDefectsPre: 0,
  minorDefectsPre: 0,
  majorDefectsPost: 0,
  minorDefectsPost: 0,
  accepted: false,
  firstPassAccepted: false,
  clientFeedbackScore: null as number | null,
  clientFeedbackComment: "" as string | null,
  moreWorkGiven: false,
};

export function TaskForm({ fresherId, tasks }: { fresherId: string; tasks: TaskJson }) {
  const [taskId, setTaskId] = useState<string>("");
  const [t, setT] = useState(EMPTY);
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = <K extends keyof typeof EMPTY>(k: K, v: (typeof EMPTY)[K]) => setT((x) => ({ ...x, [k]: v }));
  const num = (k: keyof typeof EMPTY, label: string) => (
    <Field label={label} htmlFor={`t-${k}`}>
      <Input
        id={`t-${k}`}
        type="number"
        min={0}
        value={String(t[k] ?? 0)}
        onChange={(e) => set(k, Number(e.target.value) as never)}
      />
    </Field>
  );
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const payload = {
            ...t,
            deliveredDate: t.deliveredDate || null,
            clientFeedbackScore: t.clientFeedbackScore || null,
            clientFeedbackComment: t.clientFeedbackComment || null,
          };
          const r = await logTaskAction(fresherId, payload, taskId || undefined);
          setMsg(
            r.ok
              ? {
                  tone: "good",
                  text: `Saved. Working days to first accepted client work: ${r.data.tfadDays ?? "not reached yet"}${r.data.tfadDays !== null ? " working days" : ""}.`,
                }
              : { tone: "bad", text: r.error },
          );
          if (r.ok && !taskId) setT(EMPTY);
          router.refresh();
        });
      }}
    >
      <Field label="Task" htmlFor="t-pick">
        <Select
          id="t-pick"
          value={taskId}
          onChange={(e) => {
            setTaskId(e.target.value);
            setT(e.target.value ? { ...EMPTY, ...tasks[e.target.value]! } : EMPTY);
          }}
        >
          <option value="">New task</option>
          {Object.entries(tasks).map(([id, x]) => (
            <option key={id} value={id}>
              Edit: {x.type} · {x.title}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Type" htmlFor="t-type">
          <Select id="t-type" value={t.type} onChange={(e) => set("type", e.target.value)}>
            <option value="SHADOW">Shadow (C1)</option>
            <option value="CO_LEAD">Co-Lead (C2)</option>
            <option value="LEAD">Lead (C3)</option>
          </Select>
        </Field>
        <Field label="Title" htmlFor="t-title" className="lg:col-span-2">
          <Input id="t-title" value={t.title} onChange={(e) => set("title", e.target.value)} required />
        </Field>
        <Field label="Client (anonymised)" htmlFor="t-client">
          <Input id="t-client" value={t.client} onChange={(e) => set("client", e.target.value)} required />
        </Field>
        <Field label="Start date" htmlFor="t-start">
          <Input
            id="t-start"
            type="date"
            value={t.startDate}
            onChange={(e) => set("startDate", e.target.value)}
            required
          />
        </Field>
        <Field label="Delivered date" htmlFor="t-del" hint="Leave empty if in progress">
          <Input
            id="t-del"
            type="date"
            value={t.deliveredDate}
            onChange={(e) => set("deliveredDate", e.target.value)}
          />
        </Field>
        {num("reviewRounds", "Review rounds")}
        <Field label="Client feedback (1–5)" htmlFor="t-fb">
          <Select
            id="t-fb"
            value={String(t.clientFeedbackScore ?? "")}
            onChange={(e) => set("clientFeedbackScore", e.target.value ? Number(e.target.value) : null)}
          >
            <option value="">–</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </Field>
        {num("majorDefectsPre", "Major defects before delivery")}
        {num("minorDefectsPre", "Minor defects before delivery")}
        {num("majorDefectsPost", "Major defects after delivery (escaped)")}
        {num("minorDefectsPost", "Minor defects after delivery")}
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={t.accepted} onChange={(e) => set("accepted", e.target.checked)} />{" "}
          Client accepted
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={t.firstPassAccepted}
            onChange={(e) => set("firstPassAccepted", e.target.checked)}
          />{" "}
          Accepted first pass
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={t.moreWorkGiven}
            onChange={(e) => set("moreWorkGiven", e.target.checked)}
          />{" "}
          Client gave more work
        </label>
      </div>
      <Field label="Client feedback comment" htmlFor="t-fbc">
        <Textarea
          id="t-fbc"
          value={t.clientFeedbackComment ?? ""}
          onChange={(e) => set("clientFeedbackComment", e.target.value)}
          className="min-h-16"
        />
      </Field>
      <Button type="submit" className="self-start" disabled={pending}>
        {taskId ? "Save changes" : "Log task"}
      </Button>
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
    </form>
  );
}
