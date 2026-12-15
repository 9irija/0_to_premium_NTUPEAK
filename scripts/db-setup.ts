/**
 * `npm run db:seed`: make sure the database is reachable (starting the embedded local one if
 * DATABASE_URL points at it), push the Prisma schema, then load the demo seed.
 */
import { spawn } from "child_process";
import { ensureLocalDb, loadEnv } from "./local-db";

/** Async (non-blocking) so an in-process embedded database keeps serving while the CLI runs. */
function run(command: string) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, { stdio: "inherit", shell: true });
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
    console.log("[db] pushing schema…");
    await run("npx prisma db push --skip-generate --accept-data-loss");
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
