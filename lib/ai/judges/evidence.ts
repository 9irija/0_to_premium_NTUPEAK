import { z } from "zod";
import { getLLM, type LLM } from "../llm";
import { renderPrompt } from "../prompts";

import { PACK_SECTIONS, type PackContent, type PackFlag } from "@/lib/domain/evidence-pack";

export {
  PACK_SECTIONS,
  type PackContent,
  type PackFlag,
  type PackSectionKey,
} from "@/lib/domain/evidence-pack";

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Deterministic completeness checks (always run). */
export function deterministicPackFlags(pack: PackContent): PackFlag[] {
  const flags: PackFlag[] = [];
  for (const s of PACK_SECTIONS) {
    const v = pack[s.key] ?? "";
    if (!v.trim()) flags.push({ section: s.key, issue: "Missing: this section is empty." });
    else if (words(v) < 12)
      flags.push({ section: s.key, issue: "Too thin: add specifics (at least a couple of sentences)." });
  }
  if (
    pack.verification.trim() &&
    !/test|checked|verified|reproduc|ran |run |edge case|unit|manual|staging/i.test(pack.verification)
  ) {
    flags.push({
      section: "verification",
      issue: "No concrete verification: name the tests you ran or the cases you checked.",
    });
  }
  if (pack.clarifications.trim() && !/\?|asked|answer|confirmed|replied|said/i.test(pack.clarifications)) {
    flags.push({
      section: "clarifications",
      issue: "List the actual questions you asked and the client's answers.",
    });
  }
  return flags;
}

const flagsSchema = z.object({
  flags: z.array(
    z.object({
      section: z.enum(["understanding", "clarifications", "aiGenerated", "verification", "changes", "risks"]),
      issue: z.string(),
    }),
  ),
});

/** AI assistant review of an evidence pack: deterministic flags plus (with a real provider) LLM flags. */
export async function flagEvidencePack(
  pack: PackContent,
  userId?: string,
  llm: LLM = getLLM(),
): Promise<PackFlag[]> {
  const det = deterministicPackFlags(pack);
  const { text } = renderPrompt("evidence-flags", {
    pack: PACK_SECTIONS.map((s) => `### ${s.key}\n${pack[s.key] || "(empty)"}`).join("\n\n"),
  });
  const res = await llm.object({
    task: "evidence-flags",
    system: "Output only JSON.",
    prompt: text,
    schema: flagsSchema,
    userId,
    cache: true,
    temperature: 0,
    mock: () => ({ flags: [] }),
  });
  const merged = [...det];
  for (const f of res.value.flags) if (!merged.some((m) => m.section === f.section)) merged.push(f);
  return merged;
}
