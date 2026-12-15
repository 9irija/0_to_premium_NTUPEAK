import type { Lesson, QuizQuestion } from "./quiz";

/**
 * Corporate security induction: the first thing every fresher completes, before Stage A training,
 * the viva or the simulator.
 *
 * SAMPLE POLICY for the demo. It reflects common practice at ISO 27001-certified outsourcing companies
 * but is not an official FPT Software policy. Replace it with the company's ISMS documents before a pilot.
 */
export const SECURITY_INTRO =
  "You will work with customer code, systems and data from day one. One mistake, such as a leaked file, a shared password or a clicked phishing link, can cost a customer's trust and the whole account. This induction covers the rules every engineer follows. It takes about 30 minutes and ends with a short quiz.";

export const SECURITY_LESSONS: Lesson[] = [
  {
    key: "why",
    title: "Why security matters in an outsourcing company",
    minutes: 3,
    body: [
      "Customers trust us with their source code, their systems and often their customers' data. That trust is written into contracts: NDAs, data processing agreements and security clauses that name what we may and may not do.",
      "The company is audited against ISO/IEC 27001 (information security) and customers audit us too. A single incident can trigger penalties, a lost contract and reputational damage that affects every project, not just yours.",
      "Security is part of the job, not an extra. When a rule slows you down, ask your lead for the approved way to do the task. Never work around the rule.",
    ],
    rules: [
      "Read and follow your project's NDA and security plan",
      "If unsure whether something is allowed, ask before you act",
      "Never bypass a control to save time",
    ],
  },
  {
    key: "classification",
    title: "Information classification",
    minutes: 4,
    body: [
      "All information has a classification that decides how it is stored, shared and destroyed. Public: approved for anyone (marketing pages). Internal: for employees only (org charts, internal guides). Confidential: limited to people who need it (customer source code, project documents, pricing). Restricted: the most sensitive, with named access only (production credentials, personal data, health or financial records).",
      "Customer material is Confidential at minimum, even if it looks harmless. If a document has no label, treat it as Confidential until the owner tells you otherwise.",
      "Classification follows the data: a screenshot, a copy-paste into chat or an export to Excel keeps the original classification.",
    ],
    rules: [
      "Unlabelled customer material = Confidential",
      "Share only with people on the project who need it",
      "Screenshots and exports keep the original classification",
    ],
  },
  {
    key: "data",
    title: "Customer data and personal data",
    minutes: 5,
    body: [
      "Access the minimum data you need, only in systems the customer approved. Production data never goes onto laptops, personal drives, chat tools or tickets. Reproduce bugs with anonymised or synthetic data in a test environment.",
      "Personal data (names, phone numbers, emails, IDs, health and financial details) is protected by law: Vietnam's Decree 13/2023/ND-CP on personal data protection, and the customer's laws, such as GDPR in the EU, APPI in Japan or HIPAA for US health data. These laws apply to us as the processor.",
      "If you see personal data you should not have access to, stop, do not copy it, and tell your lead.",
    ],
    rules: [
      "Minimum access, approved systems only",
      "Anonymise or use synthetic data for testing",
      "Never paste customer or personal data into tickets, chat or email",
    ],
  },
  {
    key: "accounts",
    title: "Accounts, passwords and MFA",
    minutes: 3,
    body: [
      "Your accounts are yours alone. Never share passwords or OTP codes, not even with your lead or IT. IT will never ask for your password.",
      "Use a long passphrase and the approved password manager, and turn on multi-factor authentication (MFA) everywhere it is offered. Lock your screen every time you step away (Windows + L).",
      "Customer accounts and credentials belong to the project. Store secrets in the approved vault, never in code, wikis, spreadsheets or chat.",
    ],
    rules: [
      "Never share passwords or OTP codes",
      "MFA on, screen locked when away",
      "Secrets live in the vault, never in code",
    ],
  },
  {
    key: "phishing",
    title: "Phishing and social engineering",
    minutes: 4,
    body: [
      "Attackers target new employees because they don't yet know what normal looks like. Typical signs: urgency ('within 30 minutes'), an unusual request (gift cards, password reset, invoice change), a sender address that is slightly wrong, or links that don't match the text.",
      "If a message feels off, don't click, reply or forward it. Use the 'Report phishing' button or send it to the security team. If you already clicked or typed a password, report it immediately: speed matters more than embarrassment.",
      "Social engineering also happens in person and on the phone: people tailgating through secure doors, or 'IT support' calling for your code. Verify through an official channel.",
    ],
    rules: [
      "Urgent + unusual = verify first",
      "Report, don't forward",
      "Clicked by mistake? Report it right away",
    ],
  },
  {
    key: "devices",
    title: "Devices, networks and physical security",
    minutes: 4,
    body: [
      "Use only company-managed, encrypted laptops for project work. No personal devices and no USB storage unless the project explicitly allows it. Keep the OS and tools updated.",
      "Work through the company VPN. Avoid public Wi-Fi for project work, or use the VPN if you must.",
      "Some customers require a secure project room: badge access, no phones or cameras, a clean desk. Wear your badge, don't hold doors for people you don't know, and never take photos of screens or whiteboards.",
    ],
    rules: [
      "Company laptop only; no USB storage",
      "VPN always; no public Wi-Fi without it",
      "Clean desk, badge on, no photos in project areas",
    ],
  },
  {
    key: "code-ai",
    title: "Source code and AI tools",
    minutes: 5,
    body: [
      "Customer source code stays in the customer-approved repositories. Never push it to personal GitHub accounts, public gists or code-sharing sites, even 'just for a moment'.",
      "Public AI chatbots may store and train on what you paste. Don't paste customer code, data, logs or documents into AI tools unless the customer has approved that specific tool (for example an enterprise assistant configured for the project). Using AI is encouraged, but only the approved tools.",
      "Treat AI-generated code like code from a stranger: review it for security flaws (injection, missing access checks, hard-coded secrets) and licence issues before it goes anywhere near a pull request. You are responsible for every line you submit.",
    ],
    rules: [
      "Customer code only in approved repositories",
      "Only customer-approved AI tools for project content",
      "Review AI output for security and licences: you own it",
    ],
  },
  {
    key: "incidents",
    title: "Reporting incidents",
    minutes: 3,
    body: [
      "A security incident is anything that may expose information or systems: a lost laptop or badge, an email sent to the wrong person, a secret committed to Git, a phishing click, or data seen where it shouldn't be.",
      "Report it immediately, within the hour, to your lead and the security team, even if you are not sure it is an incident. Don't try to fix or hide it yourself: deleting a commit or an email can destroy evidence the security team needs.",
      "Reporting quickly is always the right call, and people are not punished for honest mistakes reported fast. Hiding an incident is the serious breach.",
    ],
    rules: [
      "Report within the hour, even if unsure",
      "Don't cover up or 'quietly fix' it",
      "Honest, fast reporting is always right",
    ],
  },
];

export const SECURITY_QUIZ: QuizQuestion[] = [
  {
    id: "s1",
    lessonKey: "classification",
    prompt: "A customer sends you a design document with no classification label. How should you treat it?",
    options: [
      "As Public, because it has no label",
      "As Internal, so any employee can read it",
      "As Confidential until the owner says otherwise",
      "Ask a friend on another project what they would do",
    ],
    answer: 2,
    explanation: "Unlabelled customer material is Confidential by default.",
  },
  {
    id: "s2",
    lessonKey: "data",
    prompt: "A bug only reproduces with production data. What do you do?",
    options: [
      "Export the production table to your laptop to debug faster",
      "Ask for anonymised or synthetic data in a test environment, and involve your lead",
      "Paste a few customer rows into the ticket so everyone can see them",
      "Copy the data to your personal cloud drive so you can work from home",
    ],
    answer: 1,
    explanation: "Production data never leaves approved systems. Reproduce with anonymised data.",
  },
  {
    id: "s3",
    lessonKey: "code-ai",
    prompt:
      "You want an AI assistant to explain a confusing function in the customer's code. Which is acceptable?",
    options: [
      "Paste it into any free public chatbot",
      "Paste it into the AI tool the customer approved for this project",
      "Post it on a public forum and ask for help",
      "Push it to your personal GitHub and use an AI tool there",
    ],
    answer: 1,
    explanation: "Only customer-approved AI tools may see customer code.",
  },
  {
    id: "s4",
    lessonKey: "accounts",
    prompt:
      "Someone saying they are from IT calls and asks for your OTP code to 'fix your account'. What do you do?",
    options: [
      "Give it to them: IT needs it",
      "Give only the first three digits",
      "Refuse, hang up and report it through the official channel",
      "Email the code instead of saying it on the phone",
    ],
    answer: 2,
    explanation: "Never share passwords or OTP codes. IT will never ask for them.",
  },
  {
    id: "s5",
    lessonKey: "phishing",
    prompt: "You clicked a link in a suspicious email and typed your password. What now?",
    options: [
      "Do nothing and hope it was fine",
      "Change your password, report it to security immediately, and tell your lead",
      "Delete the email so nobody finds out",
      "Wait until the weekly meeting to mention it",
    ],
    answer: 1,
    explanation: "Report immediately. Fast reporting limits the damage.",
  },
  {
    id: "s6",
    lessonKey: "why",
    prompt: "A rule in your project's security plan makes a task slower. What should you do?",
    options: [
      "Skip the rule just this once; the deadline matters more",
      "Ask your lead for the approved way to do the task",
      "Find a workaround and tell nobody",
      "Ask the customer to remove the rule from the contract yourself",
    ],
    answer: 1,
    explanation: "Never bypass a control. Ask for the approved way.",
  },
  {
    id: "s7",
    lessonKey: "devices",
    prompt: "You're working from a café. Which is correct?",
    options: [
      "Use the café Wi-Fi without the VPN; it has a password",
      "Connect through the company VPN on your company laptop",
      "Use your personal tablet because it's lighter",
      "Copy the project to a USB stick in case the Wi-Fi drops",
    ],
    answer: 1,
    explanation: "Company laptop and VPN only. No personal devices or USB storage.",
  },
  {
    id: "s8",
    lessonKey: "incidents",
    prompt:
      "You accidentally committed a database password to the customer's Git repository. What's the right first step?",
    options: [
      "Force-push to delete the commit and say nothing",
      "Report it to your lead and security straight away so the password can be rotated",
      "Leave it; the repository is private",
      "Rename the variable so it is harder to find",
    ],
    answer: 1,
    explanation: "Report first: the secret must be rotated, and deleting history alone doesn't make it safe.",
  },
  {
    id: "s9",
    lessonKey: "devices",
    prompt:
      "In the customer's secure project room, a visitor without a badge asks you to hold the door. What do you do?",
    options: [
      "Hold it; being polite matters",
      "Politely ask them to badge in or contact reception",
      "Lend them your badge",
      "Take a photo of them to send to the team",
    ],
    answer: 1,
    explanation: "No tailgating. Everyone badges in.",
  },
  {
    id: "s10",
    lessonKey: "code-ai",
    prompt: "An AI assistant generated a working login function. Before opening a pull request you should…",
    options: [
      "Submit it as is; AI code is tested",
      "Review it for security flaws, secrets and licence issues, and test it",
      "Ask the AI if it is secure and trust the answer",
      "Remove the comments so reviewers don't know it came from AI",
    ],
    answer: 1,
    explanation: "You own every line you submit. Review AI output like code from a stranger.",
  },
];
