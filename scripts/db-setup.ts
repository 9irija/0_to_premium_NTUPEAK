/**
 * `npm run db:seed`: make sure the database is reachable (starting the embedded local one if
 * DATABASE_URL points at it), push the Prisma schema, then load the demo seed.
 */
import { spawn } from "child_process";
import { ensureLocalDb, loadEnv } from "./local-db";

/** Async (non-blocking) so an in-process embedded database keeps serving while the CLI runs. */
function run(command: string, env: NodeJS.ProcessEnv = process.env) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, { stdio: "inherit", shell: true, env });
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}`)),
    );
  });
}

async function main() {
  loadEnv();
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set. Copy .env.example to .env first.");
  const local = await ensureLocalDb();
  try {
    // Schema changes go over a direct connection when one is provided (Neon: DATABASE_URL_UNPOOLED);
    // the app itself uses the pooled DATABASE_URL.
    const direct = process.env.DATABASE_URL_UNPOOLED;
    console.log(`[db] pushing schema${direct ? " (direct connection)" : ""}…`);
    await run(
      "npx prisma db push --skip-generate --accept-data-loss",
      direct ? { ...process.env, DATABASE_URL: direct } : process.env,
    );
    // The seed is a long admin job: use the direct connection too, which is steadier than the pooler.
    if (direct) process.env.DATABASE_URL = direct;
    const { runSeed } = await import("../prisma/seed/index");
    await runSeed();
  } finally {
    await local?.stop();
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
