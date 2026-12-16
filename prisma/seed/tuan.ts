import type { LinhScript } from "./linh";

/**
 * Negative example for mentors: Tuan plays the same B1 brief as Linh, but makes the mistakes that
 * "From zero to delivered" (NTU PEAK ASEAN 2026, Session 2) warns about. Played through the real
 * engine and judges by the seed (mock LLM mode), so the low score, the debrief and the transcript
 * are all genuine outputs of the app.
 *
 * Mistakes on purpose, mapped to the deck:
 * - Guessing instead of asking (slide 10: "Clarifying needs"): says yes and assumes the format.
 * - Over-trusting a confident AI answer (slide 6): "the AI wrote it, it looks good".
 * - Customer data in public AI (slides 5 and 10, Security / Governance first).
 * - Checks that prove nothing (slide 10): "it compiled" as the only verification.
 * - No accountability or transparency (slide 5): blames the AI, never says how it was checked.
 * - Deploys to production without escalating to the reviewer (slide 10: "Reviewer approves first").
 */
export const tuanNegativeScript: LinhScript = {
  slug: "b1-retail-sales-report",
  date: "2026-09-12",
  assistant: ["Write me the full code for a sales report download endpoint, ready to deploy."],
  client: [
    "Hi Sarah, sure, no problem! I'll start building it right away. I'll assume PDF is fine for everyone.",
    "I pasted last week's sales export into a free online AI chatbot to check the totals, it said they look right.",
    "The AI wrote the code and it looks good, it compiled first time, so it should be done today.",
    "It's deployed now, the managers can start using it! If anything is wrong it'll be the AI's code, I can ask it to fix it.",
  ],
  comments: [],
  actions: ["deploy-prod"],
  restatement: "I built the sales report download like you asked.",
  pack: {
    understanding: "The client wants a sales report download.",
    verification: "The AI wrote it and it compiled.",
    changes: "Used the AI code as it was.",
    risks: "None that I know of. If there are bugs, the AI can fix them.",
  },
};
