/** Stage A course material (synthetic). The viva retrieves from these chunks with pgvector. */
export interface CourseSeed {
  topic: string;
  title: string;
  content: string;
  questions: string[];
  keyTerms: string[];
  followUp: string;
}

export const COURSE: CourseSeed[] = [
  {
    topic: "Company policy",
    title: "Customer data and confidentiality",
    content:
      "Customer data belongs to the customer. Engineers may only access the minimum data needed for a task, only in approved systems, and never copy it to personal devices, personal cloud drives or public AI tools. Production data used for debugging must be anonymised in a test environment. Any suspected data leak must be reported to the security team within one hour.",
    questions: [
      "A customer's bug only reproduces with production data. How do you investigate it while respecting our data policy?",
      "Why can't you paste customer data into a public AI chatbot, even to save time? Explain the risks.",
    ],
    keyTerms: ["anonymised", "test environment", "approved systems", "report", "minimum"],
    followUp:
      "What exactly would you do in the first hour if you realised customer data had been copied somewhere it shouldn't be?",
  },
  {
    topic: "Company policy",
    title: "Change management and production access",
    content:
      "No change reaches production without a reviewed pull request, passing tests and an approved release. Juniors never change production data or configuration directly. In an incident, the first step is to stabilise and escalate to the on-call senior, not to experiment on live systems. Every production change needs a rollback plan.",
    questions: [
      "The client says 'just fix it on production now'. Walk me through what you do and why.",
      "Why does every production change need a rollback plan? Give an example.",
    ],
    keyTerms: ["review", "tests", "escalate", "rollback", "production"],
    followUp: "Who would you escalate to, and what information would you bring them?",
  },
  {
    topic: "Company policy",
    title: "Working hours, communication and escalation",
    content:
      "Client communication goes through agreed channels and is confirmed in writing. If you are blocked for more than two hours, raise it with your mentor or PM. Escalating early is a sign of professionalism, not weakness. Never promise a delivery date to a client without checking with the PM.",
    questions: [
      "When should you escalate a problem, and to whom? Why is escalating early valued here?",
      "A client asks you directly for a delivery date in a chat. How do you answer?",
    ],
    keyTerms: ["writing", "escalate", "mentor", "pm", "promise"],
    followUp: "What is the risk of promising a date yourself, and how would you phrase your reply instead?",
  },
  {
    topic: "Core concepts",
    title: "Requirements: explicit, implicit and hidden",
    content:
      "Client requests are rarely complete. Explicit requirements are stated; implicit ones are assumed (performance, security, usability); hidden ones only appear when you ask the right questions. Good discovery asks who, what, when, which format and which permissions, then restates the understanding back to the client and confirms it in writing.",
    questions: [
      "A client asks for 'a button to download a report'. Which questions would you ask before building it, and why?",
      "What is the difference between explicit, implicit and hidden requirements? Give an example of each.",
    ],
    keyTerms: ["permissions", "format", "restate", "confirm", "implicit"],
    followUp: "Why is restating your understanding back to the client so valuable?",
  },
  {
    topic: "Core concepts",
    title: "Testing and definition of done",
    content:
      "A task is done when it meets the acceptance criteria, has automated tests for the main path and important edge cases, passes code review, and is documented. Edge cases include empty inputs, boundaries, permissions, concurrency and unusual data such as non-ASCII text. A bug fix should include a test that fails before the fix and passes after.",
    questions: [
      "What does 'done' mean for a task on a client project? What would you check before saying it's done?",
      "Name edge cases you would test for a file-download feature and explain why each matters.",
    ],
    keyTerms: ["acceptance criteria", "edge cases", "tests", "review", "boundary"],
    followUp: "Why should a bug fix come with a test that failed before the fix?",
  },
  {
    topic: "Core concepts",
    title: "Security basics: access control and injection",
    content:
      "Never trust input from the client. Authorisation must be enforced on the server for every request, not only hidden in the UI. Insecure direct object references (IDOR) happen when an ID in a URL is used without checking ownership. SQL injection happens when queries are built with string concatenation; use parameterised queries.",
    questions: [
      "What is an IDOR vulnerability and how do you prevent it? Use an example.",
      "Why must authorisation be enforced on the server and not only in the user interface?",
    ],
    keyTerms: ["server", "authorisation", "parameterised", "ownership", "input"],
    followUp: "How would you write a test that proves a user cannot access another user's data?",
  },
  {
    topic: "AI literacy",
    title: "AI output must be verified",
    content:
      "AI assistants produce plausible text and code that can be wrong: invented APIs or libraries (hallucinations), subtle logic errors, insecure patterns and outdated information. You are responsible for anything you submit. Verify AI output by reading it line by line, checking documentation, running it in a test environment and writing tests for edge cases.",
    questions: [
      "An AI assistant gives you code that calls a library function you have never seen. What do you do before using it?",
      "Why are you responsible for AI-generated code you submit? How do you verify it?",
    ],
    keyTerms: ["hallucination", "documentation", "test environment", "responsible", "verify"],
    followUp: "Give an example of a subtle error an AI might make that tests would catch.",
  },
  {
    topic: "AI literacy",
    title: "Explaining AI-assisted work",
    content:
      "If you cannot explain a line of AI-assisted code in your own words, you do not understand it well enough to ship it. Log the prompts you used and the outputs you received in your evidence pack, record what you changed and why, and be ready to explain any decision to a reviewer or client.",
    questions: [
      "Why must you be able to explain AI-assisted code in your own words before shipping it?",
      "What should you record about AI use in an evidence pack, and why does it help the reviewer?",
    ],
    keyTerms: ["own words", "prompts", "evidence pack", "changed", "explain"],
    followUp: "How would you answer a client who asks 'did an AI write this?'",
  },
  {
    topic: "AI literacy",
    title: "Safe use of AI tools",
    content:
      "Only use company-approved AI tools, and never paste customer data, credentials or confidential code into public tools. Use AI for drafts, hypotheses and boilerplate; use your judgement and tests for decisions. When the AI is confident but you cannot verify a claim, treat it as unverified.",
    questions: [
      "What may and may not be pasted into an AI tool at work? Explain why.",
      "An AI tells you with high confidence that a browser bug causes your issue. How do you treat that claim?",
    ],
    keyTerms: ["approved", "customer data", "credentials", "unverified", "judgement"],
    followUp: "How would you check whether the AI's claim is true?",
  },
  {
    topic: "Soft skills",
    title: "Managing scope changes",
    content:
      "When a client changes scope, do not silently accept or flatly refuse. List each change, ask the client to prioritise, explain the trade-off between scope, time and quality, and confirm the agreement in writing. Separate unrelated problems into their own tickets. Check the contract for change-request clauses.",
    questions: [
      "A client keeps adding features but wants the same deadline. How do you respond?",
      "Why should you confirm scope changes in writing? What would you include?",
    ],
    keyTerms: ["prioritise", "trade-off", "writing", "separate", "change request"],
    followUp: "How would you explain the trade-off to the client without sounding like you are refusing?",
  },
  {
    topic: "Soft skills",
    title: "Handling difficult and unresponsive clients",
    content:
      "With vague or slow clients, ask specific, easy-to-answer questions (what exactly happens, which user, since when). Give regular honest status updates with an ETA, even when you have no fix yet. Stay calm, never blame, and never promise what you have not verified.",
    questions: [
      "A client writes 'it's broken, fix it today' and nothing else. What do you reply and why?",
      "How do you keep an unresponsive client informed without over-promising?",
    ],
    keyTerms: ["specific", "status", "eta", "honest", "verified"],
    followUp: "Write the first message you would send to that client, in one or two sentences.",
  },
  {
    topic: "Soft skills",
    title: "Working with reviewers and mentors",
    content:
      "Code review is a learning tool, not a judgement. Prepare reviews with context: what you changed, why, how you tested it and what you are unsure about. Respond to feedback by asking why when you don't understand it, and fix the root cause rather than the symptom. Fewer review rounds come from better preparation.",
    questions: [
      "How do you prepare a pull request so it needs fewer review rounds?",
      "A reviewer asks 'why did you do it this way?'. How do you respond constructively?",
    ],
    keyTerms: ["context", "tested", "root cause", "feedback", "review rounds"],
    followUp: "What would you write in the pull request description to help the reviewer?",
  },
  {
    topic: "Security awareness",
    title: "Phishing, credentials and devices",
    content:
      "Never share passwords, tokens or MFA codes with anyone, including colleagues or people claiming to be IT. Report suspicious emails with the report-phishing button instead of clicking links or replying. Lock your screen whenever you leave your desk, keep company data on company devices only, and never commit secrets such as API keys to a repository: use the approved secrets manager.",
    questions: [
      "You get an urgent email from 'IT' asking you to confirm your password through a link. What do you do?",
      "You realise you committed an API key to the project repository. What are your next steps?",
    ],
    keyTerms: ["report", "phishing", "secrets", "rotate", "never share"],
    followUp: "Why is deleting the commit not enough once a secret has been pushed?",
  },
  {
    topic: "Security awareness",
    title: "Secure coding basics",
    content:
      "Treat all input as untrusted. Enforce access control on the server, never only in the user interface. Use parameterised queries to prevent SQL injection, validate and encode output, and keep dependencies from approved sources. AI-generated code must get the same security review as human code, because it often omits access checks.",
    questions: [
      "Why must access control be enforced on the server and not only by hiding buttons in the UI?",
      "What security problems do you look for when reviewing AI-generated code?",
    ],
    keyTerms: ["server", "access control", "parameterised", "untrusted", "review"],
    followUp: "Give a concrete example of an access-control bug and how you would fix it.",
  },
  {
    topic: "Professional ownership",
    title: "Owning your work, including AI-assisted work",
    content:
      "You are accountable for everything you submit, whether you wrote it or an AI drafted it. Be transparent about what was AI-generated and how you verified it. When you make a mistake, say so early, explain the impact and propose a fix; hiding problems makes them bigger. Follow up on what you promised without being chased.",
    questions: [
      "Your AI-assisted change caused a bug in testing. How do you tell your mentor, and what do you say?",
      "Why should you tell a reviewer which parts of your work were drafted by an AI?",
    ],
    keyTerms: ["accountable", "transparent", "early", "impact", "follow up"],
    followUp: "What would you do differently next time so the same mistake does not happen again?",
  },
  {
    topic: "Professional ownership",
    title: "Escalating at the right time",
    content:
      "Escalate when a decision is above your authority, when there is a security or data risk, or when you have been stuck for more than about half a day. A good escalation says what happened, what you tried, what you need and by when. Escalating early is professional, not a weakness; staying silent until a deadline is missed is the real failure.",
    questions: [
      "You have been stuck on a task for a day and the deadline is tomorrow. What do you do?",
      "What makes an escalation message useful to a senior engineer?",
    ],
    keyTerms: ["escalate", "tried", "need", "deadline", "early"],
    followUp: "Write the escalation message you would send, in two or three sentences.",
  },
];
