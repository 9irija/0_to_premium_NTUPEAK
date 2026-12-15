import fs from "fs";
import path from "path";

/**
 * Prompts are versioned files: lib/ai/prompts/<name>.v<N>.md.
 * loadPrompt picks the highest version unless one is pinned.
 */
const PROMPT_DIR = path.join(process.cwd(), "lib", "ai", "prompts");
const memo = new Map<string, { id: string; version: number; text: string }>();

export function loadPrompt(name: string, version?: number) {
  const key = `${name}@${version ?? "latest"}`;
  const hit = memo.get(key);
  if (hit) return hit;
  const files = fs.readdirSync(PROMPT_DIR).filter((f) => f.startsWith(`${name}.v`) && f.endsWith(".md"));
  const versions = files
    .map((f) => Number(f.slice(name.length + 2, -3)))
    .filter((n) => Number.isInteger(n))
    .sort((a, b) => b - a);
  const v = version ?? versions[0];
  if (v === undefined || !versions.includes(v))
    throw new Error(`Prompt not found: ${name}${version ? ` v${version}` : ""}`);
  const result = {
    id: `${name}.v${v}`,
    version: v,
    text: fs.readFileSync(path.join(PROMPT_DIR, `${name}.v${v}.md`), "utf8"),
  };
  memo.set(key, result);
  return result;
}

/** Replace {{var}} placeholders. Unknown placeholders are an error so prompts never ship half-filled. */
export function renderPrompt(name: string, vars: Record<string, string | number>, version?: number) {
  const p = loadPrompt(name, version);
  const text = p.text.replace(/\{\{(\w+)\}\}/g, (_, k: string) => {
    if (!(k in vars)) throw new Error(`Prompt ${p.id} needs variable "${k}"`);
    return String(vars[k]);
  });
  return { id: p.id, text };
}
