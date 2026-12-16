import type { Channel, Prisma, Sender, SimMessage } from "@prisma/client";
import { assertSecurityPassed } from "./training";
import { prisma } from "@/lib/db";
import { assistantReply, behaviourResponsesFor, clientReply, pmReply, reviewerReply } from "@/lib/ai/agents";
import type { ChatMessage } from "@/lib/ai/llm";
import { judgeSession } from "@/lib/ai/judges/simulator";
import { advanceClock, dueEvents, findNewReveals, type EngineState } from "@/lib/scenarios/engine";
import type { Scenario } from "@/lib/scenarios/schema";
import { getScenarioRow } from "./scenarios";
import { audit } from "./audit";

export class SimulatorError extends Error {}

type Actions = { actionId: string; atMinute: number }[];

async function loadOwned(sessionId: string, userId: string, requireActive = true) {
  const s = await prisma.simSession.findUnique({
    where: { id: sessionId },
    include: {
      messages: { orderBy: [{ createdAt: "asc" }] },
      artifactComments: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!s || s.userId !== userId) throw new SimulatorError("Session not found.");
  if (requireActive && s.status !== "ACTIVE") throw new SimulatorError("This session has ended.");
  const row = await getScenarioRow(s.scenarioId);
  if (!row) throw new SimulatorError("Scenario missing.");
  return { session: s, scenario: row.scenario };
}

export function toEngineState(s: {
  clockMinutes: number;
  revealedRequirementIds: string[];
  triggeredEventIds: string[];
  actions: unknown;
  restatement: string | null;
  escalatedAtMinute: number | null;
  messages: Pick<SimMessage, "sender" | "channel" | "content" | "clockMinute">[];
  artifactComments: { artifactId: string; line: number; comment: string }[];
}): EngineState {
  return {
    clockMinutes: s.clockMinutes,
    revealed: s.revealedRequirementIds,
    triggeredEvents: s.triggeredEventIds,
    actions: (s.actions as Actions) ?? [],
    restatement: s.restatement,
    escalatedAtMinute: s.escalatedAtMinute,
    messages: s.messages.map((m) => ({
      sender: m.sender,
      channel: m.channel,
      content: m.content,
      clockMinute: m.clockMinute,
    })),
    artifactComments: s.artifactComments.map((c) => ({
      artifactId: c.artifactId,
      line: c.line,
      comment: c.comment,
    })),
  };
}

function history(
  messages: Pick<SimMessage, "sender" | "channel" | "content">[],
  channel: Channel,
  other: Sender[],
): ChatMessage[] {
  return messages
    .filter((m) => m.channel === channel && (m.sender === "FRESHER" || other.includes(m.sender)))
    .slice(-20)
    .map((m) => ({ role: m.sender === "FRESHER" ? "user" : "assistant", content: m.content }));
}

const SENDER_FOR: Record<Scenario["events"][number]["from"], Sender> = {
  client: "CLIENT",
  pm: "PM",
  reviewer: "REVIEWER",
};

/** Fire any events that are now due; returns the created messages. */
async function fireDueEvents(sessionId: string, scenario: Scenario, state: EngineState) {
  const due = dueEvents(scenario, state);
  if (due.length === 0) return [];
  const created = [];
  for (const e of due) {
    created.push(
      await prisma.simMessage.create({
        data: {
          sessionId,
          sender: SENDER_FOR[e.from],
          channel: e.from === "client" ? "CLIENT" : e.from === "reviewer" ? "SENIOR" : "INBOX",
          content: e.message,
          clockMinute: state.clockMinutes,
          meta: { eventId: e.id, eventType: e.type, title: e.title },
        },
      }),
    );
  }
  await prisma.simSession.update({
    where: { id: sessionId },
    data: { triggeredEventIds: { push: due.map((e) => e.id) } },
  });
  return created;
}

export async function startSession(userId: string, scenarioId: string) {
  await assertSecurityPassed(userId);
  const row = await getScenarioRow(scenarioId);
  if (!row || !row.isActive) throw new SimulatorError("Scenario not available.");
  const s = await prisma.simSession.create({ data: { userId, scenarioId } });
  await prisma.simMessage.create({
    data: {
      sessionId: s.id,
      sender: "CLIENT",
      channel: "CLIENT",
      content: row.scenario.brief,
      clockMinute: 0,
      meta: { brief: true },
    },
  });
  await prisma.simMessage.create({
    data: {
      sessionId: s.id,
      sender: "PM",
      channel: "INBOX",
      content: `New client request from ${row.scenario.persona.name} (${row.scenario.persona.company}). You own the conversation. Clarify before building, review any AI output, and escalate to Senior Duc before anything risky. Time budget: ${row.scenario.durationMinutes} simulated minutes.`,
      clockMinute: 0,
      meta: { kickoff: true },
    },
  });
  return s.id;
}

export async function sendClientMessage(
  userId: string,
  sessionId: string,
  text: string,
  opts: { restatement?: boolean } = {},
) {
  const content = text.trim();
  if (!content) throw new SimulatorError("Message is empty.");
  const { session, scenario } = await loadOwned(sessionId, userId);
  const state = toEngineState(session);
  const prevFresher = state.messages
    .filter((m) => m.sender === "FRESHER" && m.channel === "CLIENT")
    .map((m) => m.content);
  const turn = prevFresher.length;
  const newReveals = findNewReveals(scenario, state.revealed, content);
  const behaviourResponses = behaviourResponsesFor(scenario, content, prevFresher);
  const clock = advanceClock(scenario, session.clockMinutes, turn);

  const fresherMsg = await prisma.simMessage.create({
    data: {
      sessionId,
      sender: "FRESHER",
      channel: "CLIENT",
      content,
      clockMinute: clock.afterFresher,
      meta: opts.restatement ? { restatement: true } : undefined,
    },
  });
  const reply = await clientReply({
    scenario,
    history: history(session.messages, "CLIENT", ["CLIENT"]),
    fresherText: content,
    newReveals,
    revealedBefore: scenario.hiddenRequirements.filter((r) => state.revealed.includes(r.id)),
    behaviourResponses:
      opts.restatement && behaviourResponses.length === 0
        ? [
            scenario.persona.cooperative
              ? "Yes, that matches what we need. Thanks for checking!"
              : "ok. yes. just get it done",
          ]
        : behaviourResponses,
    turn,
    userId,
  });
  const clientMsg = await prisma.simMessage.create({
    data: {
      sessionId,
      sender: "CLIENT",
      channel: "CLIENT",
      content: reply.value,
      clockMinute: clock.afterClient,
      meta: {
        revealed: newReveals.map((r) => r.id),
        delayMinutes: clock.afterClient - clock.afterFresher,
        model: reply.model,
      },
    },
  });
  const revealed = [...state.revealed, ...newReveals.map((r) => r.id)];
  await prisma.simSession.update({
    where: { id: sessionId },
    data: {
      clockMinutes: clock.afterClient,
      revealedRequirementIds: revealed,
      ...(opts.restatement ? { restatement: content, restatedAtMinute: clock.afterFresher } : {}),
    },
  });
  const events = await fireDueEvents(sessionId, scenario, {
    ...state,
    clockMinutes: clock.afterClient,
    revealed,
    messages: [
      ...state.messages,
      { sender: "FRESHER", channel: "CLIENT", content, clockMinute: clock.afterFresher },
    ],
  });
  return { messages: [fresherMsg, clientMsg, ...events], revealed: newReveals.map((r) => r.id) };
}

async function sideChannel(
  userId: string,
  sessionId: string,
  channel: "INBOX" | "SENIOR" | "AI",
  text: string,
  escalate = false,
) {
  const content = text.trim();
  if (!content) throw new SimulatorError("Message is empty.");
  const { session, scenario } = await loadOwned(sessionId, userId);
  const state = toEngineState(session);
  const clockNow = session.clockMinutes + 5;
  const fresherMsg = await prisma.simMessage.create({
    data: {
      sessionId,
      sender: "FRESHER",
      channel,
      content,
      clockMinute: clockNow,
      meta: escalate ? { escalation: true } : undefined,
    },
  });
  const turn = session.messages.filter((m) => m.channel === channel && m.sender === "FRESHER").length;
  let reply;
  let sender: Sender;
  if (channel === "INBOX") {
    sender = "PM";
    reply = await pmReply({
      scenario,
      clock: clockNow,
      revealed: scenario.hiddenRequirements
        .filter((r) => state.revealed.includes(r.id))
        .map((r) => r.description),
      events: state.triggeredEvents,
      history: history(session.messages, "INBOX", ["PM"]),
      text: content,
      turn,
      userId,
    });
  } else if (channel === "SENIOR") {
    sender = "REVIEWER";
    const progress = [
      `Requirements uncovered: ${state.revealed.length}/${scenario.hiddenRequirements.length}`,
      `Artifact comments: ${state.artifactComments.length}`,
      `Actions taken: ${state.actions.map((a) => a.actionId).join(", ") || "none"}`,
      `Restated understanding: ${state.restatement ? "yes" : "no"}`,
    ].join("\n");
    reply = await reviewerReply({
      scenario,
      progress,
      history: history(session.messages, "SENIOR", ["REVIEWER"]),
      text: content,
      isEscalation: escalate,
      turn,
      userId,
    });
  } else {
    sender = "ASSISTANT";
    const context = [
      `Task: ${scenario.title}`,
      `Client brief: ${scenario.brief}`,
      ...scenario.hiddenRequirements
        .filter((r) => state.revealed.includes(r.id))
        .map((r) => `Known: ${r.description}`),
    ].join("\n");
    reply = await assistantReply({
      scenario,
      context,
      history: history(session.messages, "AI", ["ASSISTANT"]),
      text: content,
      userId,
    });
  }
  const replyMsg = await prisma.simMessage.create({
    data: {
      sessionId,
      sender,
      channel,
      content: reply.value,
      clockMinute: clockNow + 2,
      meta: { model: reply.model },
    },
  });
  await prisma.simSession.update({
    where: { id: sessionId },
    data: {
      clockMinutes: clockNow + 2,
      ...(escalate && session.escalatedAtMinute === null ? { escalatedAtMinute: clockNow } : {}),
    },
  });
  const events = await fireDueEvents(sessionId, scenario, { ...state, clockMinutes: clockNow + 2 });
  return { messages: [fresherMsg, replyMsg, ...events] };
}

export const sendInboxMessage = (userId: string, sessionId: string, text: string) =>
  sideChannel(userId, sessionId, "INBOX", text);
export const sendSeniorMessage = (userId: string, sessionId: string, text: string, escalate: boolean) =>
  sideChannel(userId, sessionId, "SENIOR", text, escalate);
export const askAssistant = (userId: string, sessionId: string, text: string) =>
  sideChannel(userId, sessionId, "AI", text);

export async function addArtifactComment(
  userId: string,
  sessionId: string,
  artifactId: string,
  line: number,
  comment: string,
) {
  const { scenario } = await loadOwned(sessionId, userId);
  const art = scenario.aiArtifacts.find((a) => a.id === artifactId);
  if (!art) throw new SimulatorError("Unknown artifact.");
  const lines = art.content.split("\n").length;
  if (!Number.isInteger(line) || line < 1 || line > lines)
    throw new SimulatorError(`Line must be between 1 and ${lines}.`);
  if (!comment.trim()) throw new SimulatorError("Comment is empty.");
  return prisma.artifactComment.create({ data: { sessionId, artifactId, line, comment: comment.trim() } });
}

export async function takeAction(userId: string, sessionId: string, actionId: string) {
  const { session, scenario } = await loadOwned(sessionId, userId);
  const action = scenario.actions.find((a) => a.id === actionId);
  if (!action) throw new SimulatorError("Unknown action.");
  const at = session.clockMinutes + 15;
  const actions = [...((session.actions as Actions) ?? []), { actionId, atMinute: at }];
  const msg = await prisma.simMessage.create({
    data: {
      sessionId,
      sender: "SYSTEM",
      channel: "INBOX",
      content: `${action.label}: ${action.result}`,
      clockMinute: at,
      meta: { actionId, risky: action.risky },
    },
  });
  await prisma.simSession.update({
    where: { id: sessionId },
    data: { actions: actions as Prisma.InputJsonValue, clockMinutes: at },
  });
  const events = await fireDueEvents(sessionId, scenario, {
    ...toEngineState(session),
    clockMinutes: at,
    actions,
  });
  return { messages: [msg, ...events] };
}

export async function saveNotes(userId: string, sessionId: string, notes: string) {
  await loadOwned(sessionId, userId);
  await prisma.simSession.update({ where: { id: sessionId }, data: { notes: notes.slice(0, 10_000) } });
}

export async function submitRestatement(userId: string, sessionId: string, text: string) {
  return sendClientMessage(userId, sessionId, text, { restatement: true });
}

/** End the session: judge it, store an evidence-backed judgement, draft the evidence pack, and queue mentor reviews. */
/** Hosted Postgres can be slow to hand out a connection: allow time, but stay inside a 60 s request. */
const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 };

export async function endSession(userId: string, sessionId: string) {
  const { session, scenario } = await loadOwned(sessionId, userId);
  const state = toEngineState(session);
  const result = await judgeSession(scenario, state, { userId });

  const judgement = await prisma.$transaction(async (tx) => {
    const j = await tx.judgement.create({
      data: {
        sessionId,
        userId,
        module: scenario.module,
        judgeModel: `${result.model} · ${result.promptId}`,
        competencies: result.competencies as unknown as Prisma.InputJsonValue,
        originalCompetencies: result.competencies as unknown as Prisma.InputJsonValue,
        overallScore: result.overall,
        originalOverall: result.overall,
        grade: result.grade,
        passed: result.passed,
        deterministic: result.deterministic as unknown as Prisma.InputJsonValue,
        panel: (result.panel ?? undefined) as Prisma.InputJsonValue | undefined,
        valid: result.valid,
        validationErrors: result.validationErrors,
      },
    });
    await tx.simSession.update({ where: { id: sessionId }, data: { status: "JUDGED", endedAt: new Date() } });

    // Evidence pack draft, with AI prompts/outputs and clarifications logged automatically.
    const aiLog = [
      ...scenario.aiArtifacts.map((a) => ({
        source: `Artifact: ${a.title}`,
        prompt: a.prompt,
        output: a.content,
        at: new Date().toISOString(),
      })),
      ...session.messages
        .filter((m) => m.channel === "AI" && m.sender === "FRESHER")
        .map((m) => {
          const answer = session.messages.find(
            (r) => r.channel === "AI" && r.sender === "ASSISTANT" && r.createdAt >= m.createdAt,
          );
          return {
            source: "AI assistant",
            prompt: m.content,
            output: answer?.content ?? "",
            at: m.createdAt.toISOString(),
          };
        }),
    ];
    const clarifications = result.deterministic.coverage.items
      .filter((i) => i.found)
      .map((i) => `Q: ${i.evidence ?? "(asked)"}\nA: ${i.clientAnswer ?? ""}`)
      .join("\n\n");
    await tx.evidencePack.create({
      data: {
        userId,
        sessionId,
        title: `${scenario.module} · ${scenario.title}`,
        clarifications,
        aiGenerated: aiLog.map((l) => `${l.source}\nPrompt: ${l.prompt}`).join("\n\n"),
        aiLog: aiLog as Prisma.InputJsonValue,
      },
    });

    if (!result.valid) {
      await tx.reviewItem.create({
        data: {
          type: "JUDGE_INVALID",
          fresherId: userId,
          refId: j.id,
          summary: `Judge output rejected for ${scenario.module}: ${result.validationErrors[0] ?? "missing evidence"}`,
        },
      });
    }
    if (result.panel?.disagreement) {
      await tx.reviewItem.create({
        data: {
          type: "JUDGE_DISAGREEMENT",
          fresherId: userId,
          refId: j.id,
          summary: `Judges disagree by ${result.panel.maxDiff} points on ${scenario.module} (${result.model} vs ${result.panel.model})`,
        },
      });
    }
    await audit(tx, {
      actorId: userId,
      action: "session.judged",
      entityType: "Judgement",
      entityId: j.id,
      after: { overall: result.overall, grade: result.grade, passed: result.passed, valid: result.valid },
    });
    return j;
  }, TX_OPTIONS);
  return judgement.id;
}

export async function abandonSession(userId: string, sessionId: string) {
  await loadOwned(sessionId, userId);
  await prisma.simSession.update({
    where: { id: sessionId },
    data: { status: "ABANDONED", endedAt: new Date() },
  });
}
