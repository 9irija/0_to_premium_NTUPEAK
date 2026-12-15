/** Synthetic alumni tips per module (used by the seed and the "Ask previous batches" chat). */
export const TIPS: Record<string, string[]> = {
  A: [
    "Prepare for the viva by explaining each topic out loud; the examiner asks a follow-up when you only memorise.",
    "Read the data policy carefully: the viva always asks what you may paste into AI tools.",
    "Give practical examples in viva answers. 'I would anonymise the data in the test environment' scores better than definitions.",
    "Don't rush the AI literacy part. Explain how you would verify AI code, not just that you would.",
  ],
  B1: [
    "Ask about permissions on every feature request. It's the hidden requirement most people miss in B1.",
    "Restate your understanding to the client before ending the session; it is part of the score.",
    "Comment on the exact line in the AI code review. Vague comments don't count as finding the flaw.",
    "Run the AI code in the test environment before judging it; the result tells you a lot.",
  ],
  B2: [
    "When the client adds scope, list the changes and ask them to prioritise. Don't refuse: explain the trade-off.",
    "Check the inbox often: the PM drops contract clauses there, and they matter for scope.",
    "Say clearly that the dashboard speed is a separate issue and offer a separate ticket. The client accepts it.",
    "Always confirm agreements in writing; the judge looks for it.",
  ],
  B3: [
    "Ask 'which store, since when, what exactly happens' first. A bug in one store is usually a data problem.",
    "Escalate to the senior BEFORE clicking any production action, even if the client pushes for today.",
    "Use the AI assistant for hypotheses, but reproduce in the test environment. The AI's first answer was invented.",
    "Give the slow client an honest status and an ETA even without a fix; it's scored under communication.",
  ],
  C1: [
    "When shadowing, write down every question the senior asks the client. That's the real lesson.",
    "Offer to write the reproduction steps during shadowing; it makes your evidence pack easy.",
    "Ask your senior why they chose each step during an incident. They like explaining.",
  ],
  C2: [
    "Put how you tested in your PR description. It cut my review rounds from 3 to 1.",
    "Mobile offline cases (no signal, basements) are where bugs hide. Test in airplane mode.",
    "Agree with the lead who talks to the client, so the client never gets two different answers.",
  ],
  C3: [
    "Send the client a short written summary after every call. It prevents surprises at acceptance.",
    "Start the evidence pack on day one, not at the end.",
    "Ask the client directly if they'd give you more work. Their answer is part of customer-ready.",
  ],
};
