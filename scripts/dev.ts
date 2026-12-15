/** `npm run dev`: start the embedded local database when DATABASE_URL points at it, then Next.js. */
import { spawn } from "child_process";
import { ensureLocalDb, loadEnv } from "./local-db";

/**
 * Windows: terminals such as VS Code's start in "c:\..." (lowercase drive letter). Next.js's file
 * watcher then sees the project under two spellings and rebuilds forever, so pages keep refreshing.
 * Always run Next from the canonical "C:\..." path.
 */
function canonicalCwd(): string {
  const cwd = process.cwd();
  return process.platform === "win32" ? cwd.replace(/^[a-z]:/, (d) => d.toUpperCase()) : cwd;
}

async function main() {
  const cwd = canonicalCwd();
  if (cwd !== process.cwd()) process.chdir(cwd);
  loadEnv();
  const local = await ensureLocalDb();
  const command =
    `npx next ${process.argv[2] === "start" ? "start" : "dev"} ${process.argv.slice(3).join(" ")}`.trim();
  const child = spawn(command, { stdio: "inherit", shell: true, cwd });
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
