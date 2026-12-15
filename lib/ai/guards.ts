import crypto from "crypto";

export class RateLimitError extends Error {
  constructor(public retryAfterSeconds: number) {
    super(`Too many AI requests. Please wait ${retryAfterSeconds}s and try again.`);
    this.name = "RateLimitError";
  }
}

const windows = new Map<string, number[]>();

/**
 * Sliding-window rate limit per key (user id). In-memory: per server instance, which is enough
 * to protect free-tier quotas from runaway clients. Swap for Upstash/Redis if you scale out.
 */
export function checkRateLimit(
  key: string,
  limit = Number(process.env.LLM_RATE_LIMIT_PER_MINUTE ?? 30),
  windowMs = 60_000,
  now = Date.now(),
) {
  const hits = (windows.get(key) ?? []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    windows.set(key, hits);
    throw new RateLimitError(Math.ceil((windowMs - (now - hits[0]!)) / 1000));
  }
  hits.push(now);
  windows.set(key, hits);
}

export function resetRateLimits() {
  windows.clear();
}

/** Small LRU cache for deterministic LLM calls (judging, question generation, flags). */
export class LruCache<V> {
  private map = new Map<string, V>();
  constructor(private max = 500) {}
  get(key: string): V | undefined {
    const v = this.map.get(key);
    if (v !== undefined) {
      this.map.delete(key);
      this.map.set(key, v);
    }
    return v;
  }
  set(key: string, value: V) {
    this.map.delete(key);
    this.map.set(key, value);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value!);
  }
  get size() {
    return this.map.size;
  }
}

export function hashKey(...parts: unknown[]): string {
  return crypto.createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}
