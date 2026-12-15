import { ZodError } from "zod";
import { RateLimitError } from "@/lib/ai/guards";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

const KNOWN = [
  "SimulatorError",
  "EvidenceError",
  "VivaError",
  "GateError",
  "OverrideError",
  "FeedbackError",
  "ForbiddenError",
  "RateLimitError",
  "TrainingError",
];

/** Run an action body, turning expected errors into friendly messages (never leaking internals). */
export async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    if (err instanceof ZodError)
      return {
        ok: false,
        error: err.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "),
      };
    if (err instanceof RateLimitError) return { ok: false, error: err.message };
    const e = err as Error;
    if (KNOWN.includes(e?.constructor?.name) || KNOWN.includes(e?.name))
      return { ok: false, error: e.message };
    // Let Next.js redirects/notFound propagate.
    if (
      e &&
      typeof e === "object" &&
      "digest" in e &&
      String((e as { digest?: string }).digest).startsWith("NEXT_")
    )
      throw err;
    console.error("[action] unexpected error", err);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
