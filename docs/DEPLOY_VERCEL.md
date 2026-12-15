# Deploying the demo to Vercel

This guide puts 0 to Premium online so you can share a link instead of running it on your laptop. It uses free tiers: **Vercel** (hosting), **Neon** (Postgres with pgvector) and **Gemini** (AI).

Time needed: about 20 minutes.

> The local embedded database (PGlite) only runs on your machine. Online, the app needs a hosted Postgres, which Neon provides.

## What you need

- A GitHub account (to hold the code)
- A Vercel account (sign in with GitHub at <https://vercel.com>)
- A Neon account (<https://neon.tech>)
- A Gemini API key (<https://aistudio.google.com/apikey>), optional: without one the app runs in offline mock mode

## 1. Put the code on GitHub

Create an **empty private** repository on GitHub, then from the project folder run:

```bash
git remote add origin https://github.com/<you>/zero-to-premium.git
git push -u origin master
```

`.env` (your secrets and Gemini key) is git-ignored and is **not** uploaded. Check with `git status` that it isn't listed.

## 2. Create the database (Neon)

> **Already done on this machine.** The app is linked to the Neon project `wispy-butterfly-04966572` and it is seeded. The connection strings are in your local `.env` (`DATABASE_URL` is pooled, `DATABASE_URL_UNPOOLED` is direct). Copy them from there or from the Neon console, skip to step 4, and re-run `npm run db:seed` whenever you want to reset the demo.

1. In Neon, create a project. Pick a region close to your users, such as **AWS Asia Pacific (Singapore)** for Vietnam.
2. Open **Connection details**. You need two connection strings:
   - **Pooled** (the host contains `-pooler`): for the running app.
   - **Direct** (no `-pooler`): for creating tables and seeding.
3. Optional: if you see `prepared statement ... already exists` errors, add `&pgbouncer=true&connection_limit=1` to the end of the **pooled** string. Current Neon poolers work with Prisma without it.

Pooled (app) example:

```
postgresql://USER:PASSWORD@ep-xxx-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true&connection_limit=1
```

## 3. Create the tables and the demo data

Run this once from your machine, using the **direct** string. It creates the tables (including the pgvector extension) and loads the synthetic demo: Linh, Minh, Admin and the batches.

PowerShell:

```powershell
$env:DATABASE_URL="postgresql://USER:PASSWORD@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require"
npm run db:seed
Remove-Item Env:DATABASE_URL
```

Git Bash / macOS / Linux:

```bash
DATABASE_URL="postgresql://USER:PASSWORD@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require" npm run db:seed
```

The command line value overrides `.env`, so your local setup stays unchanged. Re-run this command any time you want to reset the online demo.

## 4. Create the Vercel project

1. In Vercel, click **Add New → Project** and import your GitHub repository.
2. The framework is detected as Next.js. Leave the build command as `npm run build`.
3. Before deploying, open **Environment Variables** and add:

| Name                                           | Value                                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                 | the **pooled** Neon string from step 2                                                                  |
| `DATABASE_URL_UNPOOLED`                        | optional: the **direct** Neon string (only used by `npm run db:seed` for schema pushes)                 |
| `AUTH_SECRET`                                  | a long random string: run `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `AUTH_TRUST_HOST`                              | `true`                                                                                                  |
| `LLM_PROVIDER`                                 | `gemini` (or `mock` for a fully offline demo)                                                           |
| `GOOGLE_GENERATIVE_AI_API_KEY`                 | your Gemini key                                                                                         |
| `NEXT_PUBLIC_DEMO_MODE`                        | `true` (shows the demo banner, role switcher and tour)                                                  |
| `NEXT_PUBLIC_FEATURE_VOICE`                    | `true`                                                                                                  |
| `DEMO_FRESHER_EMAIL` / `DEMO_FRESHER_PASSWORD` | `linh@zerotopremium.dev` / `linh-demo-123`                                                              |
| `DEMO_MENTOR_EMAIL` / `DEMO_MENTOR_PASSWORD`   | `minh@zerotopremium.dev` / `minh-demo-123`                                                              |
| `DEMO_ADMIN_EMAIL` / `DEMO_ADMIN_PASSWORD`     | `admin@zerotopremium.dev` / `admin-demo-123`                                                            |
| `DEMO_DEFAULT_PASSWORD`                        | `fresher-demo-123`                                                                                      |
| `LLM_RATE_LIMIT_PER_MINUTE`                    | `30`                                                                                                    |

The demo logins must match the ones the seed used in step 3. The seed reads them from your local `.env`, which has these values by default.

4. Optional: under **Settings → Functions**, set the region to **Singapore (sin1)** so the app sits next to the database.
5. Click **Deploy**.

## 5. Check it works

- Open `https://<your-app>.vercel.app/api/health`. You should see `"db":"up"` and the AI provider (`gemini`, or `mock` if there is no key).
- Open the app, click a demo login, and press **▶ 5-minute tour** in the banner.

## Updating the demo

- **Code changes:** push to `master` (your default branch) and Vercel redeploys automatically.
- **Reset the data:** re-run step 3.
- **New environment variables:** add them in Vercel, then click **Redeploy**.

## Things to know

- **Who can see it.** Anyone with the link can open the demo, and the demo passwords are in the README. Keep only synthetic data in it. To restrict access, turn on **Deployment Protection** in Vercel project settings, or set `NEXT_PUBLIC_DEMO_MODE=false` and change the passwords.
- **Gemini free tier.** It has per-minute and per-day request limits. When a limit is hit, that AI call falls back to mock mode and the UI marks it as a fallback, so the demo doesn't break. Google may use free-tier prompts to improve its models: another reason to keep only synthetic data in the demo.
- **The API key stays on the server.** `GOOGLE_GENERATIVE_AI_API_KEY` has no `NEXT_PUBLIC_` prefix, so it is never sent to browsers.
- **Rate limits and caches are kept per server instance.** That is fine for a demo; a real pilot should use Redis (e.g. Upstash).
- **Function duration.** AI calls are allowed up to 60 seconds (`maxDuration` in the role layouts).
- **Voice** uses the browser's speech features, so it works on the deployed site in Chrome or Edge with no extra setup.

## Troubleshooting

| Symptom                                  | Fix                                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Build fails                              | Open the build log in Vercel; run `npm run build` locally to reproduce                            |
| `prepared statement "s0" already exists` | Add `&pgbouncer=true` to the pooled `DATABASE_URL`                                                |
| Login says "Invalid email or password"   | The database wasn't seeded, or the `DEMO_*` values differ from those the seed used: re-run step 3 |
| Redirect loop or auth errors             | Set `AUTH_SECRET` and `AUTH_TRUST_HOST=true`, then redeploy                                       |
| `/api/health` shows `"provider":"mock"`  | `LLM_PROVIDER` or `GOOGLE_GENERATIVE_AI_API_KEY` is missing in Vercel; add it and redeploy        |
