# 0 to Premium

An AI simulator for fresher onboarding at FPT Software Nha Trang. It aims to shorten **TFAD (Time to First Accepted Deliverable)**, not the training itself. Freshers rehearse real client situations with AI agents, AI judges grade them with quoted evidence, mentors keep the final say, and readiness is tracked from Stage A through to **Customer-Ready**.

> All data in this repository is synthetic. Never load real customer data.

## Quick start (no installs beyond Node)

```bash
npm install
cp .env.example .env          # then set AUTH_SECRET (any long random string)
npm run db:seed               # starts an embedded Postgres (PGlite + pgvector) on :5433, pushes the schema, seeds
npm run dev                   # http://localhost:3000
```

You don't need Docker or a Postgres install. When `DATABASE_URL` points at `127.0.0.1:5433`, `npm run dev` / `npm run db:seed` start an embedded PGlite server automatically, with its data in `./.pglite`. Point `DATABASE_URL` anywhere else (Neon, Docker, CI) and the embedded server is skipped.

### Using Neon instead (current setup on this machine)

This project is linked to a Neon project (see `neon.ts`). `neon init` wrote `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct) into `.env`, so `npm run dev` and `npm run db:seed` use Neon and skip the embedded server. `db:seed` pushes the schema over `DATABASE_URL_UNPOOLED` when it is set, then seeds through the pooled URL. Neon's pooler works with Prisma without `pgbouncer=true`.

To go back to the embedded database, set `DATABASE_URL` to the local URL from `.env.example` and remove `DATABASE_URL_UNPOOLED`.

### Demo accounts

| Role                                        | Email                            | Password         |
| ------------------------------------------- | -------------------------------- | ---------------- |
| Fresher (Linh, full journey)                | linh@zerotopremium.dev           | linh-demo-123    |
| Mentor (Minh)                               | minh@zerotopremium.dev           | minh-demo-123    |
| PM / Admin                                  | admin@zerotopremium.dev          | admin-demo-123   |
| New joiner (Vy, no training yet)            | vy.new@zerotopremium.dev         | fresher-demo-123 |
| Struggling fresher (Tuan, negative example) | tran.minh.tuan@zerotopremium.dev | fresher-demo-123 |
| Other synthetic freshers                    | _(see seed)_                     | fresher-demo-123 |

Sign in as Vy to see the security induction gate from the start. Sign in as Tuan, or open **Example freshers** on the mentor dashboard, to see a negative example: the same B1 brief as Linh, failed with the mistakes the "From zero to delivered" session warns about (guessing instead of asking, customer data in public AI, trusting AI code because "it compiled", deploying without a reviewer, blaming "the AI").

The login page has one-click demo buttons. A demo banner lets you switch roles and start the **5-minute guided tour**.

## Training (Stage A)

1. **Corporate security induction** comes first for every fresher: 8 short lessons (classification, customer and personal data, accounts and MFA, phishing, devices, source code and AI tools, incident reporting) and a 10-question scenario quiz (pass mark 80%). It unlocks the viva and the simulator. The content is a sample policy; replace it with the company's official ISMS documents (`lib/training/security.ts`).
2. **Domain track**: Automotive, Healthcare, Finance or Retail & e-commerce, each with lessons, a glossary, questions to ask the client, linked simulator scenarios ("Your domain") and a knowledge check (pass mark 75%). Content lives in `lib/training/domains.ts`.
3. **AI viva**.

Stage A advancement requires all three. Mentors see each fresher's training status on the fresher page.

## Simulator grading and demo history

- **Marks and pass rule.** Every rubric is marked out of **240**: **6 equal sections of 40 marks**. The simulator sections are requirements, scope, AI verification, communication, risk, and ownership & transparency. The viva topics are company policy, core concepts, AI literacy, soft skills, security awareness and professional ownership. Scores show as marks and a percentage. Grade bands: A+ ≥ 93%, A ≥ 86%, B ≥ 72%, C ≥ 50%, D below. **B or better passes** (≥ 72%, 172.8 / 240), provided no competency is Underprepared. An Underprepared competency caps the grade at C, so grade and pass always agree. All of this lives in `lib/domain/config.ts`.
- **Grades come from what you did.** Rule-based checks (hidden requirements uncovered, AI code flaws spotted in review, safe testing, escalation before risky actions, restating) are blended 50/50 with the AI judge, whose every score must quote the transcript. A one-word chat scores about 20 (D).
- **The simulator page shows your latest grade** per scenario (and your best, if higher). Open any past session to see its full debrief.
- **The clock is simulated.** Each message moves it forward (your time plus the client's reply delay). Running out of time is a warning, not an error.
- **Seeded history is real.** Every seeded session is a stored transcript played through the same engine and judges: Linh's three strong sessions plus a rushed first B1 attempt (D), Tuan's failing sessions, and generated sessions for the other freshers at their skill level, including failed attempts followed by retakes.
- **AI calls are time-limited.** Each one has a time limit (15 s for chat, 20 s for judging), retries at most once, and backs off for a minute after a rate limit, so a slow free-tier provider falls back to the offline replies instead of hanging.

## Voice

With `NEXT_PUBLIC_FEATURE_VOICE=true`, freshers can **speak their answers instead of typing** in the simulator (client messages, restatement, code-review comments), the viva and the explain-it check. Viva questions and client replies can be read aloud, and so can the debrief. Everything uses the browser's speech features (best in Chrome or Edge), so there's no API cost. Set `NEXT_PUBLIC_SPEECH_LANG` (default `en-US`) to change the recognition language.

## AI providers

| `LLM_PROVIDER`                    | Key variable                   | Default model                 |
| --------------------------------- | ------------------------------ | ----------------------------- |
| `gemini` **(default, free tier)** | `GOOGLE_GENERATIVE_AI_API_KEY` | gemini-2.5-flash              |
| `groq`                            | `GROQ_API_KEY`                 | llama-3.3-70b-versatile       |
| `anthropic`                       | `ANTHROPIC_API_KEY`            | claude-sonnet-5-5             |
| `openai`                          | `OPENAI_API_KEY`               | gpt-4o-mini                   |
| `mock`                            | none                           | deterministic, scenario-aware |

**To use Gemini for free:** create a key at <https://aistudio.google.com/apikey>, put it in `.env` as `GOOGLE_GENERATIVE_AI_API_KEY=...`, and restart `npm run dev`. The pill in the top bar shows the active provider.

- If the selected provider has no key, the app logs a warning and runs in **mock mode**, so the demo always works.
- If a provider call fails at runtime (quota, network), that call falls back to the mock and the UI marks it as a fallback.
- All structured outputs are validated with Zod. Results are cached (LRU) and rate-limited per user (`LLM_RATE_LIMIT_PER_MINUTE`).
- `JUDGE_SECONDARY_PROVIDER` turns on a two-model judge panel. If the two judges' scores differ by more than 15 points, the case goes to mentor review.
- Tests, CI and the seed always use `mock`.

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    F[Fresher UI<br/>simulator · viva · evidence]
    M[Mentor UI<br/>reviews · overrides · approvals]
    P[PM/Admin UI<br/>analytics · scenarios · audit]
  end
  subgraph Next.js App Router
    MW[middleware<br/>Auth.js + RBAC]
    SA[Server actions]
    API[/api/evidence export<br/>/api/health/]
    SV[lib/services<br/>simulator · evidence · viva · stage-c · readiness · overrides]
    DOM[lib/domain<br/>grading · gates · TFAD · stats · metrics]
    ENG[lib/scenarios engine<br/>reveals · events · deterministic checks]
    AI[lib/ai<br/>provider abstraction · agents · judges · retrieval]
  end
  DB[(Postgres + pgvector<br/>Neon / PGlite)]
  LLM[[Gemini · Groq · Anthropic · OpenAI · mock]]
  F & M & P --> MW --> SA --> SV
  API --> SV
  SV --> DOM & ENG & AI
  SV --> DB
  AI --> LLM
  AI --> DB
```

- **Business rules** live in `lib/domain/config.ts` (grade bands, pass marks, customer-ready definition, TFAD rules), and every gate reads from there.
- **Scenarios** are versioned JSON files in `scenarios/`, checked against `lib/scenarios/schema.ts`. Editing one in the admin UI creates a new version, and old sessions keep their version.
- **Prompts** are versioned markdown files (`lib/ai/prompts/<name>.vN.md`). The highest version is used.
- **Judging** combines deterministic checks (requirements revealed, seeded flaws found, expected behaviours) with LLM scoring. Every competency must quote verbatim evidence from the transcript, and invalid outputs are retried once and then sent to mentors. Mentor overrides need a comment and are audited.

## Scripts

| Command                                 | What it does                                                       |
| --------------------------------------- | ------------------------------------------------------------------ |
| `npm run dev`                           | Start embedded DB (if local) + Next dev server                     |
| `npm run db:seed`                       | Push schema and reseed all synthetic data (destructive)            |
| `npm run db:local`                      | Run only the embedded Postgres on :5433                            |
| `npm run lint` / `typecheck` / `format` | Quality checks                                                     |
| `npm test`                              | Vitest unit tests (domain, engine, AI, judges)                     |
| `npm run test:e2e`                      | Playwright journey tests (needs a seeded DB; starts `npm run dev`) |
| `npm run build`                         | Production build                                                   |

`E2E_PORT=3100 npm run test:e2e` starts a separate test server (own build folder, always in mock mode), so it can run next to your own `npm run dev`. On Windows, if the downloaded Chromium is blocked, use an installed browser: `PW_CHANNEL=chrome npm run test:e2e`. The e2e suite's last test approves Linh's advancement. Run `npm run db:seed` afterwards to reset the demo.

## Deploying (Vercel + Neon, free tiers)

Step-by-step guide: **[docs/DEPLOY_VERCEL.md](docs/DEPLOY_VERCEL.md)**. In short: create a Neon database, seed it once from your machine with `npm run db:seed` and the Neon URL, import the GitHub repo into Vercel, and set the environment variables. For a real pilot, set `NEXT_PUBLIC_DEMO_MODE=false` and change all demo passwords.

## Adding a scenario

1. Copy one of `scenarios/*.json` and give it a new `slug`, set `version: 1`, and choose a module (`B1`, `B2` or `B3`).
2. Define the hidden `requirements` (with keyword `triggers`; `"a+b"` means both words must appear), timed `events`, `artifacts` with `seededFlaws` (line numbers + keywords), `actions`, `expectedBehaviours` and a `debrief`.
3. Run `npm test`, because the schema test validates every file. Then run `npm run db:seed`, or paste the file into **Admin → Scenarios** to publish it as a new version.

## Project layout

```
app/                 routes (fresher/, mentor/, admin/, api/, login/)
components/          ui/, shell/ (nav, demo banner, tour), charts/, domain/
lib/domain/          pure business logic + config (unit-tested)
lib/scenarios/       scenario schema, loader, simulation engine
lib/ai/              providers, guards, agents, judges, prompts, embeddings, retrieval
lib/services/        DB-backed use cases (all writes audited)
lib/actions/         server actions (thin wrappers over services)
prisma/              schema + seed (Linh's journey, batches, alumni tips)
scenarios/           versioned scenario JSON
scripts/             embedded DB + dev/seed orchestration
tests/unit, tests/e2e
docs/                deployment guide (DEPLOY_VERCEL.md)
```

See [BUILD_SUMMARY.md](BUILD_SUMMARY.md) for what was built, how it maps to the brief, and its known limitations.
