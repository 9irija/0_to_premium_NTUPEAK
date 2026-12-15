/** Evidence-pack structure. Client-safe: no server-only imports, so UI components can use it. */
export const PACK_SECTIONS = [
  {
    key: "understanding",
    label: "My understanding of the client's need",
    hint: "In your own words: what does the client actually need, and why?",
  },
  {
    key: "clarifications",
    label: "Clarifications I asked for, and the answers",
    hint: "Each question you asked and the answer you got.",
  },
  {
    key: "aiGenerated",
    label: "What the AI generated",
    hint: "Prompts and outputs. Logged automatically where possible; add anything else.",
  },
  {
    key: "verification",
    label: "How I verified the AI output",
    hint: "Tests run, edge cases checked, how you reproduced issues.",
  },
  {
    key: "changes",
    label: "What I fixed or changed",
    hint: "What you changed versus the AI's version, and why.",
  },
  {
    key: "risks",
    label: "Open risks and assumptions",
    hint: "Anything not yet verified, assumptions you made, follow-ups.",
  },
] as const;
export type PackSectionKey = (typeof PACK_SECTIONS)[number]["key"];
export type PackContent = Record<PackSectionKey, string>;

export interface PackFlag {
  section: PackSectionKey;
  issue: string;
}
