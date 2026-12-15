/**
 * Zero-install local Postgres for development and tests.
 *
 * Runs PGlite (Postgres compiled to WASM) with the pgvector extension and serves it over the
 * Postgres wire protocol, so Prisma connects with a normal DATABASE_URL (127.0.0.1:5433).
 * Data persists in ./.pglite. In production use Neon (see README).
 *
 * `npm run db:seed` and `npm run dev` start it automatically when needed; `npm run db:local` runs it alone.
 */
import net from "net";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

export function loadEnv() {
  try {
    process.loadEnvFile(".env");
  } catch {
    /* no .env: rely on the real environment */
  }
}

/** Host/port when DATABASE_URL points at the local embedded database, else null. */
export function localDbTarget(url = process.env.DATABASE_URL ?? ""): { host: string; port: number } | null {
  try {
    const u = new URL(url);
    if (!["127.0.0.1", "localhost"].includes(u.hostname)) return null;
    const port = Number(u.port || 5432);
    return port === Number(process.env.LOCAL_DB_PORT ?? 5433) ? { host: "127.0.0.1", port } : null;
  } catch {
    return null;
  }
}

export function portOpen(port: number, host = "127.0.0.1"): Promise<boolean> {
  return new Promise((resolve) => {
    const s = net.connect({ port, host });
    s.once("connect", () => {
      s.end();
      resolve(true);
    });
    s.once("error", () => resolve(false));
  });
}

export async function startLocalDb(port: number, dataDir = process.env.LOCAL_DB_DIR ?? "./.pglite") {
  const db = await PGlite.create({ dataDir, extensions: { vector } });
  await db.exec("CREATE EXTENSION IF NOT EXISTS vector;");
  const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 50 });
  await server.start();
  console.log(`[local-db] PGlite + pgvector on postgresql://127.0.0.1:${port} (data: ${dataDir})`);
  return {
    async stop() {
      await server.stop();
      await db.close();
    },
  };
}

/** Start the embedded database if DATABASE_URL points at it and nothing is listening yet. */
export async function ensureLocalDb() {
  const target = localDbTarget();
  if (!target) return null;
  if (await portOpen(target.port)) return null;
  return startLocalDb(target.port);
}

if (process.argv[1] && /local-db\.ts$/.test(process.argv[1])) {
  loadEnv();
  const port = localDbTarget()?.port ?? Number(process.env.LOCAL_DB_PORT ?? 5433);
  startLocalDb(port)
    .then((h) => {
      const shutdown = async () => {
        await h.stop();
        process.exit(0);
      };
      process.on("SIGINT", shutdown);
      process.on("SIGTERM", shutdown);
    })
    .catch((err) => {
      console.error("[local-db] failed to start", err);
      process.exit(1);
    });
}
