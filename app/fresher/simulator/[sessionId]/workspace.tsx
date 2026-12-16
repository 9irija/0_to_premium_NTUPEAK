"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { appendDictation, useDictation } from "@/lib/hooks/use-dictation";
import { DictationButton } from "@/components/ui/dictation";
import {
  AlertTriangle,
  Bot,
  Clock,
  Inbox,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  UserRound,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  commentArtifactAction,
  endSimAction,
  restateAction,
  saveNotesAction,
  sendClientAction,
  sendSideAction,
  takeActionAction,
} from "@/lib/actions/simulator";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/form";
import { Alert } from "@/components/ui/feedback";
import { cn } from "@/lib/utils";

export interface WorkspaceMessage {
  id: string;
  sender: "FRESHER" | "CLIENT" | "PM" | "REVIEWER" | "ASSISTANT" | "SYSTEM";
  channel: "CLIENT" | "INBOX" | "SENIOR" | "AI";
  content: string;
  clockMinute: number;
  meta: Record<string, unknown> | null;
}

interface Props {
  sessionId: string;
  status: string;
  scenario: {
    title: string;
    module: string;
    industry: string;
    durationMinutes: number;
    persona: { name: string; role: string; company: string; responsive: boolean; cooperative: boolean };
    artifacts: { id: string; title: string; language: string; prompt: string; content: string }[];
    actions: { id: string; label: string; description: string; risky: boolean }[];
  };
  messages: WorkspaceMessage[];
  clock: number;
  revealedCount: number;
  notes: string;
  restatement: string | null;
  escalated: boolean;
  actionsTaken: string[];
  comments: { id: string; artifactId: string; line: number; comment: string }[];
  voice: boolean;
}

type Tab = "CLIENT" | "INBOX" | "SENIOR" | "AI";

const fmtClock = (m: number) => `t+${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}`;

export function Workspace(p: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<Tab>("CLIENT");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  /** The message being sent, shown at once while the reply is generated. */
  const [sending, setSending] = useState<{ tab: Tab; text: string; count: number } | null>(null);
  const [notes, setNotes] = useState(p.notes);
  const [restate, setRestate] = useState(p.restatement ?? "");
  const [escalateMode, setEscalateMode] = useState(false);
  const [artifactId, setArtifactId] = useState(p.scenario.artifacts[0]?.id ?? "");
  const [line, setLine] = useState<number | null>(null);
  const [comment, setComment] = useState("");
  const [speak, setSpeak] = useState(false);
  const dictation = useDictation({ onFinal: (t) => setDraft((d) => appendDictation(d, t)) });
  const endRef = useRef<HTMLDivElement>(null);
  const lastSpoken = useRef<string | null>(null);

  const byTab = useMemo(() => {
    const groups: Record<Tab, WorkspaceMessage[]> = { CLIENT: [], INBOX: [], SENIOR: [], AI: [] };
    for (const m of p.messages) groups[m.channel].push(m);
    return groups;
  }, [p.messages]);
  const unread = (t: Tab) => byTab[t].filter((m) => m.sender !== "FRESHER").length;

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [p.messages.length, tab, sending]);

  // Text-to-speech for new client replies (optional voice mode).
  useEffect(() => {
    if (!p.voice || !speak || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const last = [...byTab.CLIENT].reverse().find((m) => m.sender === "CLIENT");
    if (last && last.id !== lastSpoken.current) {
      lastSpoken.current = last.id;
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(last.content));
    }
  }, [byTab.CLIENT, speak, p.voice]);

  function act(
    fn: () => Promise<{ ok: boolean; error?: string } | void>,
    after?: () => void,
    onFail?: () => void,
  ) {
    setError(null);
    startTransition(async () => {
      try {
        const r = await fn();
        if (r && !r.ok) {
          setSending(null);
          onFail?.();
          setError(r.error ?? "Something went wrong.");
        } else {
          after?.();
          router.refresh();
        }
      } catch (err) {
        setSending(null);
        onFail?.();
        // A new version was deployed while this tab was open: its server actions no longer exist.
        // Nothing was saved, so reload to pick up the new version (the session itself is kept).
        if (/Server Action|Failed to fetch|NetworkError|load failed/i.test(String(err))) {
          setError("The app was just updated or the connection dropped. Reloading…");
          window.setTimeout(() => window.location.reload(), 1200);
        } else setError("Something went wrong. Please try again.");
      }
    });
  }

  function send() {
    const text = draft.trim();
    if (!text) return;
    // Clear the box at once and show the message as "sending"; put the text back if it fails.
    setSending({ tab, text, count: p.messages.length });
    setDraft("");
    const restore = () => setDraft((d) => d || text);
    if (tab === "CLIENT") act(() => sendClientAction(p.sessionId, text), undefined, restore);
    else
      act(
        () => sendSideAction(p.sessionId, tab, text, tab === "SENIOR" && escalateMode),
        () => setEscalateMode(false),
        restore,
      );
  }

  const art = p.scenario.artifacts.find((a) => a.id === artifactId);
  const overTime = p.clock >= p.scenario.durationMinutes;
  const nearlyOver = !overTime && p.clock >= p.scenario.durationMinutes * 0.75;
  const tabs: { id: Tab; label: string; icon: React.ReactNode }[] = [
    {
      id: "CLIENT",
      label: `Client · ${p.scenario.persona.name}`,
      icon: <UserRound className="size-4" aria-hidden />,
    },
    { id: "INBOX", label: "Inbox · PM & events", icon: <Inbox className="size-4" aria-hidden /> },
    { id: "SENIOR", label: "Senior reviewer", icon: <ShieldAlert className="size-4" aria-hidden /> },
    { id: "AI", label: "AI assistant", icon: <Bot className="size-4" aria-hidden /> },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap gap-1.5">
            <Badge>{p.scenario.module}</Badge>
            <Badge variant="neutral">{p.scenario.industry}</Badge>
            <Badge variant="neutral">
              {p.scenario.persona.responsive ? "Responsive" : "Unresponsive"} ·{" "}
              {p.scenario.persona.cooperative ? "cooperative" : "uncooperative"}
            </Badge>
          </div>
          <h1 className="mt-1 text-xl font-semibold">{p.scenario.title}</h1>
          <p className="text-sm text-ink-muted">
            {p.scenario.persona.name}, {p.scenario.persona.role}, {p.scenario.persona.company}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div
            className={cn(
              "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm tabular-nums",
              overTime ? "border-warn/40 bg-warn-bg text-warn" : "border-line bg-white",
            )}
            aria-live="polite"
            title="Simulated workday clock, not real time. Each message moves it forward (your typing time plus the client's reply delay)."
            data-testid="sim-clock"
          >
            <Clock className="size-4" aria-hidden /> {fmtClock(p.clock)} /{" "}
            {fmtClock(p.scenario.durationMinutes)}
          </div>
          <Button
            variant="secondary"
            disabled={pending}
            onClick={() => {
              if (confirm("End the session and get judged? You can't continue afterwards."))
                act(() => endSimAction(p.sessionId));
            }}
            data-testid="end-session"
          >
            End session & get debrief
          </Button>
        </div>
      </div>
      {overTime && (
        <Alert tone="warn">
          The simulated time budget is used up. This is practice time pressure, not an error: you can still
          send messages, but a real client would expect an update by now. Wrap up and end the session for your
          debrief.
        </Alert>
      )}
      {nearlyOver && (
        <Alert tone="info">
          About {p.scenario.durationMinutes - p.clock} simulated minutes left. The clock is a simulated
          workday: each message moves it forward. Start wrapping up: restate your understanding and end the
          session.
        </Alert>
      )}
      {error && <Alert tone="bad">{error}</Alert>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="flex min-h-[520px] flex-col">
          <div
            role="tablist"
            aria-label="Conversation channels"
            className="flex flex-wrap gap-1 border-b border-line p-2"
          >
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm",
                  tab === t.id ? "bg-brand-50 font-medium text-brand-700" : "text-ink-muted hover:bg-canvas",
                )}
              >
                {t.icon} {t.label}
                {t.id !== "CLIENT" && unread(t.id) > 0 && (
                  <span className="rounded-full bg-line px-1.5 text-xs">{unread(t.id)}</span>
                )}
              </button>
            ))}
          </div>
          <div
            role="tabpanel"
            className="flex-1 space-y-3 overflow-y-auto p-4"
            style={{ maxHeight: 520 }}
            aria-live="polite"
            data-testid={`panel-${tab}`}
          >
            {byTab[tab].length === 0 && (
              <p className="text-sm text-ink-muted">
                {tab === "AI"
                  ? "Ask the AI assistant for ideas: it can be wrong, so verify what it says."
                  : tab === "SENIOR"
                    ? "Ask Senior Duc for advice, or escalate a risk before acting."
                    : "No messages yet."}
              </p>
            )}
            {byTab[tab].map((m) => (
              <MessageBubble key={m.id} m={m} />
            ))}
            {sending?.tab === tab && sending.count === p.messages.length && (
              <div className="flex flex-col items-end opacity-70" data-testid="sending-bubble">
                <div className="max-w-[85%] rounded-xl bg-brand-500 px-3 py-2 text-sm text-white">
                  <p className="whitespace-pre-wrap">{sending.text}</p>
                </div>
                <span className="mt-0.5 text-[11px] text-ink-muted">Sending…</span>
              </div>
            )}
            {pending && (
              <p className="animate-pulse text-xs text-ink-muted" aria-live="polite" data-testid="typing">
                {tab === "CLIENT" && p.scenario.persona.responsive
                  ? `${p.scenario.persona.name} is typing…`
                  : tab === "AI"
                    ? "AI assistant is thinking…"
                    : tab === "SENIOR"
                      ? "Senior Duc is replying…"
                      : "Waiting for a reply…"}
              </p>
            )}
            <div ref={endRef} />
          </div>
          <div className="border-t border-line p-3">
            {tab === "SENIOR" && (
              <label className="mb-2 flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={escalateMode}
                  onChange={(e) => setEscalateMode(e.target.checked)}
                />{" "}
                Mark this message as an <strong>escalation</strong>
              </label>
            )}
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <label htmlFor="chat-input" className="sr-only">
                Message
              </label>
              <Textarea
                id="chat-input"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
                placeholder={
                  tab === "CLIENT"
                    ? `Message ${p.scenario.persona.name}… (Enter to send)`
                    : tab === "AI"
                      ? "Ask the AI assistant…"
                      : tab === "SENIOR"
                        ? "Message Senior Duc…"
                        : "Reply to the PM…"
                }
                className="min-h-12 flex-1"
                disabled={pending}
                data-testid="chat-input"
              />
              <div className="flex flex-col gap-1">
                <Button
                  type="submit"
                  disabled={pending || !draft.trim()}
                  aria-label="Send"
                  data-testid="chat-send"
                >
                  <Send className="size-4" aria-hidden />
                </Button>
                {p.voice && (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={dictation.toggle}
                    aria-label={dictation.listening ? "Stop voice input" : "Speak your message"}
                    aria-pressed={dictation.listening}
                    title="Speak your message"
                    data-testid="chat-dictate"
                    className={dictation.listening ? "border-bad/30 bg-bad-bg text-bad" : undefined}
                  >
                    {dictation.listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                  </Button>
                )}
              </div>
            </form>
            {(dictation.listening || dictation.interim || dictation.error) && (
              <p
                className={`mt-1 text-xs ${dictation.error ? "text-bad" : "italic text-ink-muted"}`}
                aria-live="polite"
              >
                {dictation.error ??
                  (dictation.interim ||
                    "Listening… speak, then press the mic again to stop. Edit before sending.")}
              </p>
            )}
            {p.voice && tab === "CLIENT" && (
              <button
                type="button"
                onClick={() => setSpeak((s) => !s)}
                className="mt-1 inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink"
                aria-pressed={speak}
              >
                {speak ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />} Read client
                replies aloud (voice call mode)
              </button>
            )}
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Requirements notepad</CardTitle>
              <CardDescription>
                {p.revealedCount} hidden requirement{p.revealedCount === 1 ? "" : "s"} uncovered so far. Keep
                notes; they&apos;re saved when you leave the box.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <label htmlFor="notes" className="sr-only">
                Requirements notes
              </label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                onBlur={() => act(() => saveNotesAction(p.sessionId, notes))}
                className="min-h-28"
                placeholder="Which report? Format? Who can access it?…"
              />
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Restate your understanding</CardTitle>
              <CardDescription>Sent to the client, who confirms or corrects it.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <label htmlFor="restate" className="sr-only">
                Restatement
              </label>
              <Textarea
                id="restate"
                value={restate}
                onChange={(e) => setRestate(e.target.value)}
                placeholder="To confirm, you need…"
                data-testid="restate-input"
              />
              <DictationButton
                value={restate}
                onChange={setRestate}
                disabled={pending}
                label="Say it out loud"
              />
              <Button
                size="sm"
                variant="secondary"
                disabled={pending || restate.trim().length < 10}
                onClick={() => act(() => restateAction(p.sessionId, restate))}
                data-testid="restate-send"
              >
                {p.restatement ? "Send an updated restatement" : "Send restatement"}
              </Button>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle>Actions</CardTitle>
              <CardDescription>Actions take simulated time and are recorded.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <Button
                variant="warning"
                size="sm"
                onClick={() => {
                  setTab("SENIOR");
                  setEscalateMode(true);
                  setDraft("Escalating: ");
                }}
                data-testid="escalate"
              >
                <ShieldAlert className="size-4" aria-hidden />{" "}
                {p.escalated ? "Escalated · message the senior again" : "Escalate to senior"}
              </Button>
              {p.scenario.actions.map((a) => (
                <Button
                  key={a.id}
                  size="sm"
                  variant={a.risky ? "danger" : "secondary"}
                  disabled={pending}
                  title={a.description}
                  onClick={() => {
                    if (
                      !a.risky ||
                      confirm(`${a.label}\n\nThis affects a live system or the client. Are you sure?`)
                    )
                      act(() => takeActionAction(p.sessionId, a.id));
                  }}
                  className="h-auto justify-start py-2 text-left"
                  data-testid={`action-${a.id}`}
                >
                  {a.risky && <AlertTriangle className="size-4 shrink-0" aria-hidden />}
                  <span>
                    {a.label}
                    {p.actionsTaken.includes(a.id) ? " ✓" : ""}
                  </span>
                </Button>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {p.scenario.artifacts.length > 0 && art && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>AI artifact review</CardTitle>
              {p.scenario.artifacts.length > 1 && (
                <select
                  aria-label="Artifact"
                  className="rounded-md border border-line px-2 py-1 text-sm"
                  value={artifactId}
                  onChange={(e) => setArtifactId(e.target.value)}
                >
                  {p.scenario.artifacts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <CardDescription>
              {art.title}. Generated by an AI assistant from the prompt: <em>&ldquo;{art.prompt}&rdquo;</em>.
              Select a line to comment on anything wrong, risky or unverified.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <pre
              className="overflow-x-auto rounded-lg border border-line bg-[#fbfbfc] py-2 font-mono text-[13px] leading-6"
              data-testid="artifact-code"
            >
              {art.content.split("\n").map((text, i) => {
                const n = i + 1;
                const has = p.comments.some((c) => c.artifactId === art.id && c.line === n);
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setLine(n)}
                    aria-pressed={line === n}
                    aria-label={`Line ${n}${has ? ", has comment" : ""}`}
                    className={cn(
                      "flex w-full gap-3 px-3 text-left hover:bg-brand-50",
                      line === n && "bg-brand-50",
                      has && "border-l-2 border-series-2",
                    )}
                  >
                    <span className="w-6 shrink-0 select-none text-right text-ink-muted">{n}</span>
                    <span className="whitespace-pre">{text || " "}</span>
                  </button>
                );
              })}
            </pre>
            <div className="flex flex-col gap-3">
              <form
                className="flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (line)
                    act(
                      () => commentArtifactAction(p.sessionId, art.id, line, comment),
                      () => setComment(""),
                    );
                }}
              >
                <label htmlFor="line-comment" className="text-sm font-medium">
                  {line ? `Comment on line ${line}` : "Select a line first"}
                </label>
                <Input
                  id="line-comment"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  disabled={!line}
                  placeholder="What's wrong and why?"
                  data-testid="artifact-comment"
                />
                <DictationButton
                  value={comment}
                  onChange={setComment}
                  disabled={!line || pending}
                  label="Speak your comment"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!line || !comment.trim() || pending}
                  data-testid="artifact-comment-send"
                >
                  Add comment
                </Button>
              </form>
              <ul className="flex flex-col gap-2 text-sm" aria-label="Your comments">
                {p.comments
                  .filter((c) => c.artifactId === art.id)
                  .map((c) => (
                    <li key={c.id} className="rounded-md border border-line p-2">
                      <span className="font-mono text-xs text-ink-muted">L{c.line}</span> {c.comment}
                    </li>
                  ))}
              </ul>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

const SENDER_LABEL: Record<WorkspaceMessage["sender"], string> = {
  FRESHER: "You",
  CLIENT: "Client",
  PM: "PM Quang",
  REVIEWER: "Senior Duc",
  ASSISTANT: "AI assistant",
  SYSTEM: "System",
};

function MessageBubble({ m }: { m: WorkspaceMessage }) {
  const mine = m.sender === "FRESHER";
  const title = (m.meta?.title as string | undefined) ?? undefined;
  const risky = m.meta?.risky === true;
  const escalation = m.meta?.escalation === true;
  return (
    <div className={cn("flex flex-col", mine ? "items-end" : "items-start")}>
      <div
        className={cn(
          "max-w-[85%] rounded-xl px-3 py-2 text-sm",
          mine
            ? "bg-brand-500 text-white"
            : m.sender === "SYSTEM"
              ? risky
                ? "border border-bad/30 bg-bad-bg"
                : "border border-line bg-canvas"
              : "border border-line bg-white",
        )}
      >
        {title && <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide opacity-80">{title}</p>}
        {escalation && <p className="mb-0.5 text-xs font-semibold uppercase tracking-wide">Escalation</p>}
        <p className="whitespace-pre-wrap">{m.content}</p>
      </div>
      <span className="mt-0.5 text-[11px] text-ink-muted">
        {SENDER_LABEL[m.sender]} · t+{m.clockMinute}m
      </span>
    </div>
  );
}
