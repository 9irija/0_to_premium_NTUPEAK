import { generateObject, generateText } from "ai";
import type { z } from "zod";
import {
  buildModel,
  DEFAULT_MODELS,
  hasKey,
  parseProvider,
  resolveProvider,
  type ProviderName,
} from "./providers";
import { checkRateLimit, hashKey, LruCache } from "./guards";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface BaseRequest {
  /** Short task label, used for logging and cache keys. */
  task: string;
  system: string;
  /** User id for rate limiting. */
  userId?: string;
  /** Cache identical calls (use for judging/generation, not for live chat). */
  cache?: boolean;
  temperature?: number;
}

export interface TextRequest extends BaseRequest {
  messages: ChatMessage[];
  /** Deterministic, scenario-aware response used in mock mode (and as a fallback on provider errors). */
  mock: () => string;
}

export interface ObjectRequest<T> extends BaseRequest {
  prompt: string;
  schema: z.ZodType<T>;
  mock: () => T;
}

export interface LlmResult<T> {
  value: T;
  /** "provider:model" that produced the value. */
  model: string;
  /** True when the real provider failed and the deterministic mock answered instead. */
  fallback: boolean;
}

export interface LLM {
  provider: ProviderName;
  model: string;
  isMock: boolean;
  text(req: TextRequest): Promise<LlmResult<string>>;
  object<T>(req: ObjectRequest<T>): Promise<LlmResult<T>>;
}

const cache = new LruCache<unknown>(500);

/**
 * Keep every request well inside the host's time limit (Vercel: 60 s). A slow or rate-limited
 * provider must never leave a fresher waiting: we time out, retry at most once, and after a
 * rate-limit error skip the provider for a minute, using the deterministic fallback instead.
 */
const TEXT_TIMEOUT_MS = 15_000;
const OBJECT_TIMEOUT_MS = 20_000;
const COOL_DOWN_MS = 60_000;
let coolDownUntil = 0;
function noteFailure(err: unknown) {
  const msg = String((err as Error)?.message ?? err);
  if (/429|rate|quota|exhausted|too many/i.test(msg)) coolDownUntil = Date.now() + COOL_DOWN_MS;
}
const coolingDown = () => Date.now() < coolDownUntil;

export function createLLM(provider: ProviderName, modelOverride?: string): LLM {
  if (provider === "mock") {
    return {
      provider,
      model: "mock",
      isMock: true,
      async text(req) {
        if (req.userId) checkRateLimit(req.userId);
        return { value: req.mock(), model: "mock:deterministic", fallback: false };
      },
      async object<T>(req: ObjectRequest<T>) {
        if (req.userId) checkRateLimit(req.userId);
        return { value: req.schema.parse(req.mock()), model: "mock:deterministic", fallback: false };
      },
    };
  }

  const modelId = modelOverride || DEFAULT_MODELS[provider];
  const label = `${provider}:${modelId}`;

  return {
    provider,
    model: modelId,
    isMock: false,
    async text(req) {
      if (req.userId) checkRateLimit(req.userId);
      const key = req.cache ? hashKey(label, req.task, req.system, req.messages) : null;
      if (key) {
        const hit = cache.get(key) as string | undefined;
        if (hit !== undefined) return { value: hit, model: label, fallback: false };
      }
      try {
        if (coolingDown()) throw new Error("provider cooling down after a rate limit");
        const model = await buildModel(provider, modelId);
        const { text } = await generateText({
          model,
          system: req.system,
          messages: req.messages,
          temperature: req.temperature ?? 0.7,
          maxRetries: 1,
          abortSignal: AbortSignal.timeout(TEXT_TIMEOUT_MS),
        });
        if (key) cache.set(key, text);
        return { value: text.trim(), model: label, fallback: false };
      } catch (err) {
        noteFailure(err);
        console.error(
          `[ai] ${req.task} failed on ${label}, using deterministic fallback:`,
          (err as Error).message,
        );
        return { value: req.mock(), model: "mock:fallback", fallback: true };
      }
    },
    async object<T>(req: ObjectRequest<T>) {
      if (req.userId) checkRateLimit(req.userId);
      const key = req.cache ? hashKey(label, req.task, req.system, req.prompt) : null;
      if (key) {
        const hit = cache.get(key) as T | undefined;
        if (hit !== undefined) return { value: hit, model: label, fallback: false };
      }
      try {
        if (coolingDown()) throw new Error("provider cooling down after a rate limit");
        const model = await buildModel(provider, modelId);
        const { object } = await generateObject({
          model,
          schema: req.schema,
          system: req.system,
          prompt: req.prompt,
          temperature: req.temperature ?? 0.2,
          maxRetries: 1,
          abortSignal: AbortSignal.timeout(OBJECT_TIMEOUT_MS),
        });
        const value = req.schema.parse(object);
        if (key) cache.set(key, value);
        return { value, model: label, fallback: false };
      } catch (err) {
        noteFailure(err);
        console.error(
          `[ai] ${req.task} failed on ${label}, using deterministic fallback:`,
          (err as Error).message,
        );
        return { value: req.schema.parse(req.mock()), model: "mock:fallback", fallback: true };
      }
    },
  };
}

let primary: LLM | null = null;

/** The configured LLM (LLM_PROVIDER + LLM_MODEL). */
export function getLLM(): LLM {
  if (!primary) primary = createLLM(resolveProvider(), process.env.LLM_MODEL || undefined);
  return primary;
}

/** Optional second judge for the multi-model panel: JUDGE_SECONDARY_PROVIDER with its own key. */
export function getSecondaryJudge(): LLM | null {
  const p = parseProvider(process.env.JUDGE_SECONDARY_PROVIDER);
  if (!p || p === "mock" || !hasKey(p)) return null;
  const first = getLLM();
  if (first.isMock || p === first.provider) return null;
  return createLLM(p);
}

export function aiStatus() {
  const llm = getLLM();
  const second = getSecondaryJudge();
  return {
    provider: llm.provider,
    model: llm.model,
    isMock: llm.isMock,
    panel: second ? `${second.provider}:${second.model}` : null,
  };
}

/** For tests. */
export function resetLLM() {
  primary = null;
}
