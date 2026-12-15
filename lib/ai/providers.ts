import type { LanguageModel } from "ai";

export const PROVIDERS = ["mock", "gemini", "groq", "anthropic", "openai"] as const;
export type ProviderName = (typeof PROVIDERS)[number];

export const DEFAULT_MODELS: Record<Exclude<ProviderName, "mock">, string> = {
  gemini: "gemini-2.5-flash",
  groq: "llama-3.3-70b-versatile",
  anthropic: "claude-sonnet-5-5",
  openai: "gpt-4o-mini",
};

const KEY_ENV: Record<Exclude<ProviderName, "mock">, string> = {
  gemini: "GOOGLE_GENERATIVE_AI_API_KEY",
  groq: "GROQ_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
};

export function hasKey(p: ProviderName): boolean {
  return p === "mock" || Boolean(process.env[KEY_ENV[p]]?.trim());
}

export function parseProvider(value: string | undefined): ProviderName | null {
  const v = (value ?? "").trim().toLowerCase();
  if (v === "google") return "gemini";
  return (PROVIDERS as readonly string[]).includes(v) ? (v as ProviderName) : null;
}

/** Resolve the configured provider; falls back to mock (with a warning) when its API key is missing. */
export function resolveProvider(value = process.env.LLM_PROVIDER): ProviderName {
  const p = parseProvider(value) ?? "mock";
  if (!hasKey(p)) {
    if (process.env.NODE_ENV !== "test")
      console.warn(
        `[ai] LLM_PROVIDER=${p} but ${KEY_ENV[p as Exclude<ProviderName, "mock">]} is not set: using mock mode.`,
      );
    return "mock";
  }
  return p;
}

/** Build an AI SDK model. Imports are dynamic so mock mode never loads provider SDKs. */
export async function buildModel(p: Exclude<ProviderName, "mock">, modelId: string): Promise<LanguageModel> {
  switch (p) {
    case "gemini": {
      const { google } = await import("@ai-sdk/google");
      return google(modelId);
    }
    case "groq": {
      const { groq } = await import("@ai-sdk/groq");
      return groq(modelId);
    }
    case "anthropic": {
      const { anthropic } = await import("@ai-sdk/anthropic");
      return anthropic(modelId);
    }
    case "openai": {
      const { openai } = await import("@ai-sdk/openai");
      return openai(modelId);
    }
  }
}
