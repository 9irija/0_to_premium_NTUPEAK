/** `npm run dev`: start the embedded local database when DATABASE_URL points at it, then Next.js. */
import { spawn } from "child_process";
import { ensureLocalDb, loadEnv } from "./local-db";

async function main() {
  loadEnv();
  const local = await ensureLocalDb();
  const command =
    `npx next ${process.argv[2] === "start" ? "start" : "dev"} ${process.argv.slice(3).join(" ")}`.trim();
  const child = spawn(command, { stdio: "inherit", shell: true });
  const stop = async () => {
    child.kill();
    await local?.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  child.on("exit", async (code) => {
    await local?.stop();
    process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
