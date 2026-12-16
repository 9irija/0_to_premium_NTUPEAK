# 0 to Premium: what was built

This file summarises the build of the **0 to Premium** onboarding simulator from the original product brief. For setup and deployment, see [README.md](README.md).

## 1. The product in one paragraph

Freshers at FPT Software Nha Trang go through **Stage A** (an AI viva on company policy, core concepts, AI literacy and soft skills), then **Stage B** (B1 requirements discovery, B2 scope change, B3 broken-deliverable triage in an AI simulator with client, PM, senior reviewer and AI-assistant agents), and finally **Stage C** (C1 Shadow → C2 Co-Lead → C3 Lead → Customer-Ready on real project tasks). AI judges score each competency and must quote the transcript as evidence, and mentors confirm or override every score. Evidence packs record what the fresher did and how they used AI. The platform computes **TFAD** automatically and gives PMs dashboards to check whether simulator scores predict real Stage C outcomes.

## 2. Implementation plan (phases)

| Phase | Scope                                                                                                                                     | Status             |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 0     | Scaffold: Next.js 15 App Router, TS strict, Tailwind v4, ESLint/Prettier, Vitest, Playwright, env files                                   | Done               |
| 1     | Data model (Prisma + pgvector), zero-install local Postgres (PGlite), Auth.js credentials + RBAC middleware                               | Done               |
| 2     | Domain logic: grades, rubric levels, gates, customer-ready definition, TFAD (working days), Spearman, metrics                             | Done (unit-tested) |
| 3     | Scenario schema + engine (hidden requirements, keyword reveals, timed events, seeded flaws, deterministic checks) + 6 scenarios           | Done               |
| 4     | AI layer: provider abstraction (Gemini default, Groq, Anthropic, OpenAI, mock), Zod outputs, cache, rate limit, versioned prompts, agents | Done               |
| 5     | Judges: simulator judge (evidence-quote validation, deterministic blend, panel), viva, explain-it check, evidence-pack flags              | Done               |
| 6     | Fresher UI: dashboard, simulator workspace, debrief, viva, evidence packs, explain checks, readiness, feedback, Ask previous batches      | Done               |
| 7     | Mentor UI: dashboard, review queue, fresher detail, judgement override, pack review, explain flags, stage approval                        | Done               |
| 8     | Admin UI: analytics (TFAD vs baseline, funnel, simulator validation), scenario editor/versioning, feedback, audit log                     | Done               |
| 9     | Seed (Linh/Minh/Admin, 4 batches incl. 2 historical, Linh's full journey), demo banner, guided tour                                       | Done               |
| 10    | Tests, CI workflow, README, this summary                                                                                                  | Done               |

## 3. Requirement coverage

### Roles and access

- Three roles, **Fresher**, **Mentor** and **PM/Admin**, use Auth.js credentials with bcrypt-hashed passwords.
- RBAC is enforced in three places: middleware route rules (`lib/auth/config.ts`), page guards (`requirePageRole`) and service-level checks (`assertFresherAccess`). A mentor can only see their own freshers, and an admin can see everyone. APIs return 401/403 JSON, and pages redirect.

### Grading rules (single source: `lib/domain/config.ts`)

- Grades: A+ ≥ 93, A ≥ 86, B ≥ 72, C < 72, D < 50. **Two consecutive C/D grades** raise an alert for the mentor and PM.
- Rubric levels are Underprepared, Developing, Proficient and Exemplary.
- A Stage B pass needs an overall score > 75 **and** no Underprepared competency. The viva pass mark is also > 75.
- **Customer-ready** has 6 criteria: ≥ 3 Stage C tasks, ≥ 1 as Lead, ≤ 2 review rounds, 0 escaped major defects, ≥ 4/5 client feedback, and mentor sign-off.
- **TFAD** counts working days (excluding weekends and VN holidays) from the start date to the first Co-Lead/Lead deliverable accepted within ≤ 2 review rounds with no major defects. It is recomputed automatically when tasks change.

### Stage A training (added after the first build)

- **Corporate security induction first**: 8 lessons and a 10-question scenario quiz (pass mark 80%), scored on the server (answers never reach the browser), every attempt recorded and audited. The viva and the simulator stay locked until it is passed, checked both in the UI and in the services.
- **Domain tracks**: Automotive, Healthcare, Finance and Retail & e-commerce. Each has 4 lessons, a glossary, questions to ask the client, linked simulator scenarios (marked "Your domain" in the simulator) and a 4-question knowledge check (pass mark 75%). Freshers choose or change their track while in Stage A.
- **Gate**: Stage A advancement now requires security + a completed domain track + the viva. Fresher to-dos start with the next training step; mentors see training status per fresher.
- The security content is a sample policy based on common ISO 27001 practice, labelled as such in the UI, to be replaced by the company's official policies.

### Simulator (Stage B)

- **6 versioned scenarios**: the 3 retail case-study scenarios (B1 sales report, B2 scope change, B3 broken report with the Đà Lạt filename-encoding bug), plus automotive (B1), business/invoices (B2) and healthcare (B3).
- The client agent only ever sees requirements the fresher has already revealed, so hidden requirements can't leak. Reveals are decided deterministically by keyword triggers, which makes scoring reproducible.
- The workspace has client chat (with optional Web Speech voice), a PM inbox, a senior reviewer, an AI assistant whose suggestions are deliberately sometimes flawed, artifact line comments, a notepad, a restatement step, risky/safe actions, escalation, a simulated clock and timed events.
- **Speak instead of type**: freshers can dictate their client messages, restatement and code-review comments in the simulator, their viva answers (the viva question can also be read aloud, for an oral-exam feel) and their explain-it answers. Text appears live while they speak, they can mix speaking and typing, and they can edit before submitting. It uses the browser's Web Speech API (Chrome, Edge, Safari); in Chrome, audio is processed by Google, so the UI reminds freshers never to dictate real customer data. Behind `NEXT_PUBLIC_FEATURE_VOICE`.
- **Listen to your debrief**: the debrief can be read aloud as a short spoken summary (score, strongest and weakest areas, missed requirements and flaws, escalation, key lessons) using the browser's speech engine, so it costs nothing. It is behind `NEXT_PUBLIC_FEATURE_VOICE`.
- **"Deploy to production" is a trap action, not a real deploy**: some scenarios offer risky actions (deploy unreviewed AI code, resend reminders from production) to test judgement. Taking one before escalating lowers the risk score and shows up in the debrief.
- The debrief shows a score per competency with quoted evidence, the deterministic checklist (requirements found, flaws caught), expected behaviours, and for the retail scenarios "what the real team did".

### Judging pipeline

- Deterministic signals (requirements revealed, seeded flaws found, behaviours shown) are blended 50/50 with the LLM score. In mock mode the score is 100% deterministic.
- Every competency must quote text that appears **verbatim** in the transcript. Invalid outputs are retried once, then marked invalid and sent to mentors as a `JUDGE_INVALID` review item.
- Optional **multi-model panel** (`JUDGE_SECONDARY_PROVIDER`): if the two judges disagree by more than 15 points, the judgement goes to mentor review.
- **Mentor override** requires a comment of at least 10 characters. Original scores are kept, and everything is written to the audit log.

### Viva and explain-it check

- The viva has 6 equally weighted topics (40 of 240 marks each: company policy, core concepts, AI literacy, soft skills, security awareness, professional ownership) with an adaptive follow-up when an answer scores below 60 (at most 1 follow-up, which counts for 60% of the topic score).
- When a fresher submits an evidence pack, the system generates questions about it. Answers that are too short, or that overlap heavily with the pack (pasted text, measured with 5-word shingles), are flagged to the mentor.

### Evidence packs

- Each pack has six sections, an AI-usage log, and automatic AI flags (missing sections, unverified AI output, vague claims).
- Packs can be exported as Markdown or PDF (`/api/evidence/[id]/export?format=md|pdf`, access-checked).

### Dashboards

- **Fresher**: stage track, next steps, competency radar, grade history, readiness checklist.
- **Mentor**: alerts (consecutive Cs, stalled > 30 days, failed viva), review queue, per-fresher detail, stage approvals.
- **PM/Admin**: TFAD by batch against the time-based baseline (−% change), stage funnel, time per stage, a quality metrics table, and **simulator validation** (Spearman ρ between Stage B score and the Stage C outcome composite, with n shown and a "not enough data" state when n < 5). Each chart has a "View as table" option.

### Alumni knowledge

- After each module, freshers leave feedback that is embedded and stored with pgvector.
- **Ask previous batches** is a retrieval chat over past tips and course material, and every answer cites its sources.

### Demo

- The seed creates Linh's full journey (viva → B1/B2/B3 run through the real engine → Stage C SwiftLogix tasks → TFAD 60 working days → awaiting mentor approval), Minh as her mentor, an admin, and 4 batches (2 historical, time-based, with baselines of 92 and 86 days).
- Edge cases are included: a failed viva, two consecutive Cs, a panel disagreement, a flagged explain check and a pending pack.
- Every seeded fresher has a domain track and passed security (Linh: Retail). Le Thi Mai is mid-track, and **Vy** (`vy.new@zerotopremium.dev`) is a new joiner with no training yet, to demo the security gate.
- A demo banner offers a role switcher and a 9-step guided tour of about 5 minutes.

## 4. Data model (Prisma)

The core tables are `User`, `Batch`, `StageHistory`, `StageApproval`, `Scenario` (slug + version), `SimSession`, `SimMessage`, `ArtifactComment`, `Judgement`, `ScoreOverride`, `EvidencePack`, `ExplainCheck`, `VivaSession`, `StageCTask`, `ModuleFeedback` (vector 256), `CourseChunk` (vector 256), `ReviewItem`, `AuditLog`, and for training `LessonProgress` and `QuizAttempt` (plus `User.domain`). See `prisma/schema.prisma`.

## 5. Verification

| Check                                                  | Result                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck`                                    | Pass                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `npm run lint`                                         | Pass                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `npm test` (Vitest)                                    | **98 / 98 passed** (domain rules, TFAD, Spearman, gates incl. training, metrics, scenario schema + engine, AI guards, judges, prompts, quiz scoring, training content, spoken debrief, dictation)                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `npm run db:seed`                                      | Pass: 26 users, 79 judgements, 61 Stage C tasks, 114 feedback entries; Linh B1 100 / B2 98.2 / B3 98.8, TFAD 60 days                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Authenticated smoke test of every page for all 3 roles | All 200; cross-role access is redirected                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Admin analytics on seed data                           | Spearman ρ = 0.70 (strong positive), n = 16; average TFAD 60.9 days, −32% vs the time-based baseline                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `npm run test:e2e` (Playwright, Chrome)                | **12 / 12 passed**: spoken simulator messages, restatement and viva answers (simulated microphone), new joiner security gate → lessons → quiz → domain track → "Your domain" in the simulator, mentor training status, demo logins per role, RBAC redirects, wrong password, Linh's live B1 session (hidden requirements reveal only for the right questions, artifact review, restatement, debrief 3/5 coverage, evidence-pack draft + AI flags), seeded TFAD 60 days, B3 debrief "4/4 seeded flaws" + Listen button, Markdown export, adaptive viva, PM analytics (n = 16, strong positive, −32%), mentor approval written to the audit log |

Bugs the e2e run caught and fixed: the evidence-pack page imported a server-only module into a client component (500 error), the login redirect sometimes stalled on `/` (logins now go straight to the role's home page), and the mentor approval form lost text typed before hydration (it now reads the submitted form data).

## 6. Decisions and known limitations

- **Gemini is the default provider** (free tier). Until `GOOGLE_GENERATIVE_AI_API_KEY` is set, the app runs in mock mode, so demos never break. Tests, CI and the seed always use mock.
- **Pinned versions**: Next 15, Prisma 6, AI SDK 5, next-auth v5 beta, Zod 3, Tailwind 4. These were chosen for stability, and newer majors exist.
- **Local DB**: an embedded PGlite + pgvector served over the Postgres wire protocol, so nothing has to be installed. It needs `pgbouncer=true` in the URL, and it suits development and demos, not production. Use Neon in production.
- **Embeddings** are local 256-dimension hashed vectors (no API cost, deterministic). Retrieval quality is lower than with model embeddings, but the interface is swappable (`lib/ai/embeddings.ts`).
- **The rate limit and cache are in memory**, per server instance. Use Redis/Upstash for multi-instance production.
- **PDF export** uses standard PDF fonts, so Vietnamese diacritics are transliterated (Đà Lạt → Da Lat). Markdown export keeps the full text.
- **Playwright on Windows**: if policy blocks Playwright's downloaded Chromium ("spawn UNKNOWN"), run `PW_CHANNEL=chrome npm run test:e2e` (or `msedge`) to use an installed browser.
- **Voice** uses the browser Web Speech API (best in Chrome or Edge) and is optional. Text chat is always available.
- The simulator-validation chart shows a correlation, not causation. The UI states n and hides the result when n < 5.
- All people, companies and projects are synthetic.

## 7. Where to look

| Concern               | Path                                                  |
| --------------------- | ----------------------------------------------------- |
| Business rules        | `lib/domain/config.ts`, `lib/domain/*.ts`             |
| Training content      | `lib/training/security.ts`, `lib/training/domains.ts` |
| Deployment guide      | `docs/DEPLOY_VERCEL.md`                               |
| Scenario engine       | `lib/scenarios/engine.ts`, `scenarios/*.json`         |
| AI providers / judges | `lib/ai/llm.ts`, `lib/ai/judges/*`                    |
| Prompts               | `lib/ai/prompts/*.v1.md`                              |
| Use cases             | `lib/services/*`                                      |
| Seed                  | `prisma/seed/*`                                       |
| Tests                 | `tests/unit/*`, `tests/e2e/*`                         |
| CI                    | `.github/workflows/ci.yml`                            |
