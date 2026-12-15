import type { Lesson, QuizQuestion } from "./quiz";

/**
 * Stage A training, split by customer domain. Every fresher completes the security induction first,
 * then one domain track (assigned by their project, or chosen), then the AI viva.
 * Simulator scenarios are linked by slug so the simulator can highlight "your domain".
 */
export interface DomainTrack {
  key: DomainKey;
  name: string;
  tagline: string;
  overview: string;
  lessons: Lesson[];
  glossary: { term: string; meaning: string }[];
  /** Questions a good engineer asks a client in this domain. */
  clientQuestions: string[];
  scenarioSlugs: string[];
  quiz: QuizQuestion[];
}

export const DOMAIN_KEYS = ["automotive", "healthcare", "finance", "retail"] as const;
export type DomainKey = (typeof DOMAIN_KEYS)[number];

export function isDomainKey(v: unknown): v is DomainKey {
  return typeof v === "string" && (DOMAIN_KEYS as readonly string[]).includes(v);
}

export const DOMAINS: DomainTrack[] = [
  {
    key: "automotive",
    name: "Automotive",
    tagline: "Vehicle software, safety standards and dealer systems",
    overview:
      "Automotive customers (carmakers and their suppliers) build software that runs inside vehicles and the systems around them: connected-car apps, dealer and after-sales platforms, and manufacturing tools. Projects follow formal processes, require traceability from requirement to test, and treat safety as non-negotiable.",
    lessons: [
      {
        key: "landscape",
        title: "How the automotive software world works",
        minutes: 6,
        body: [
          "OEMs (the carmakers) buy systems from Tier 1 suppliers, who buy components from Tier 2 suppliers. We usually work for a Tier 1 or directly for an OEM's IT or after-sales division.",
          "A modern car has dozens of ECUs (electronic control units) connected by in-vehicle networks. Around the car sit connected services (apps, telematics, over-the-air updates) and business systems (dealer management, service booking, warranty, parts).",
          "Vehicle programmes run for years, across many variants and markets. A small change can have to be validated across every variant, so expect careful change control.",
        ],
        rules: [
          "Know whether your code runs in the vehicle or around it",
          "Ask which variants and markets are affected",
          "Expect formal change requests",
        ],
      },
      {
        key: "safety",
        title: "Functional safety and process standards",
        minutes: 7,
        body: [
          "ISO 26262 covers functional safety. Each safety goal gets an ASIL (Automotive Safety Integrity Level) from A (lowest) to D (highest), which decides how strict development and testing must be.",
          "Automotive SPICE (ASPICE) assesses process maturity: requirements, architecture, implementation, testing and their traceability. Customers often require level 2 or 3, which means documented, reviewed and traceable work.",
          "Coding standards such as MISRA C/C++ restrict risky language features in embedded code. Static analysis findings must be fixed or formally justified.",
        ],
        rules: [
          "Every requirement traces to design, code and test",
          "Follow the coding standard; justify any deviation",
          "Never skip a review on safety-related code",
        ],
      },
      {
        key: "architecture",
        title: "Architecture and cybersecurity you will meet",
        minutes: 6,
        body: [
          "AUTOSAR is the standard software architecture for ECUs: Classic for real-time control units, Adaptive for high-performance computers. Communication runs over CAN, LIN, FlexRay or automotive Ethernet, and diagnostics use UDS.",
          "Cars are now connected, so they are attack targets. ISO/SAE 21434 and UNECE regulations R155 (cybersecurity) and R156 (software updates) require threat analysis and secure update processes.",
          "Off-board systems (booking, dealer and warranty platforms) are ordinary web and mobile systems, with very real business rules around branches, capacity and service types.",
        ],
        rules: [
          "Learn the project's architecture before changing it",
          "Treat vehicle interfaces as security-critical",
          "Business rules in dealer systems matter as much as code",
        ],
      },
      {
        key: "ways",
        title: "Working on automotive projects",
        minutes: 5,
        body: [
          "Most projects follow a V-model: requirements and design on the left, verification on the right. Reviews, test reports and defect classifications are deliverables in their own right.",
          "Japanese and German customers in particular expect precise, written communication and early escalation. 'Probably fine' is not an acceptable status: say what was tested and what wasn't.",
          "Hardware-in-the-loop (HIL) benches and test vehicles are scarce. Plan your tests and book bench time early.",
        ],
        rules: [
          "State exactly what was verified",
          "Escalate early and in writing",
          "Documentation is a deliverable",
        ],
      },
    ],
    glossary: [
      { term: "OEM", meaning: "Original equipment manufacturer: the carmaker" },
      { term: "Tier 1", meaning: "Supplier that delivers systems directly to the OEM" },
      { term: "ECU", meaning: "Electronic control unit: an embedded computer in the vehicle" },
      { term: "ASIL", meaning: "Automotive Safety Integrity Level (A–D) from ISO 26262" },
      { term: "ASPICE", meaning: "Automotive SPICE: process assessment model" },
      { term: "AUTOSAR", meaning: "Standard ECU software architecture (Classic / Adaptive)" },
      { term: "CAN", meaning: "Controller Area Network: common in-vehicle bus" },
      { term: "OTA", meaning: "Over-the-air software update" },
      { term: "MISRA", meaning: "Coding guidelines for safety-critical C/C++" },
    ],
    clientQuestions: [
      "Which vehicle variants, markets and model years does this affect?",
      "Is this function safety-relevant, and if so which ASIL?",
      "Which process level and traceability tool does the project use?",
      "What test environment is available: simulation, HIL bench or vehicle?",
    ],
    scenarioSlugs: ["b1-automotive-service-booking"],
    quiz: [
      {
        id: "au1",
        lessonKey: "safety",
        prompt: "What does an ASIL D rating tell you about a function?",
        options: [
          "It is cosmetic and needs little testing",
          "It has the highest safety integrity requirements",
          "It only runs in diesel vehicles",
          "It is an AUTOSAR module name",
        ],
        answer: 1,
        explanation: "ASIL ranges from A (lowest) to D (highest) under ISO 26262.",
      },
      {
        id: "au2",
        lessonKey: "safety",
        prompt: "Why does ASPICE care about traceability?",
        options: [
          "To prove every requirement is designed, implemented and tested",
          "To track who drank the last coffee",
          "It doesn't; traceability is optional",
          "To speed up releases by skipping reviews",
        ],
        answer: 0,
        explanation: "Traceability links requirements to design, code and tests.",
      },
      {
        id: "au3",
        lessonKey: "landscape",
        prompt: "A client asks for a 'small' change to a dealer booking rule. What should you ask first?",
        options: [
          "Nothing; small changes need no questions",
          "Which branches, variants or markets it applies to",
          "Whether you can deploy it straight to production",
          "Which font the booking page uses",
        ],
        answer: 1,
        explanation: "Automotive changes often differ by branch, variant or market.",
      },
      {
        id: "au4",
        lessonKey: "architecture",
        prompt: "Which regulation covers vehicle cybersecurity management?",
        options: ["UNECE R155", "PCI DSS", "HIPAA", "ISO 9001"],
        answer: 0,
        explanation: "UNECE R155 (with ISO/SAE 21434) covers vehicle cybersecurity.",
      },
    ],
  },
  {
    key: "healthcare",
    name: "Healthcare",
    tagline: "Patient data, interoperability and clinical safety",
    overview:
      "Healthcare customers run hospital and clinic systems, patient apps, booking and reminders, labs and imaging. The data is among the most sensitive there is, systems must interoperate through standards, and a silent failure can affect patient care.",
    lessons: [
      {
        key: "landscape",
        title: "The healthcare systems landscape",
        minutes: 5,
        body: [
          "Typical systems include EHR/EMR (electronic health records), HIS (hospital information system), LIS (laboratory), PACS (medical imaging), patient portals and apps, booking and reminders, and billing with insurers.",
          "The users are clinicians (doctors, nurses), administrative staff and patients, each with very different needs and permissions. Clinicians have little time, so workflows must be fast and unambiguous.",
          "Systems rarely stand alone: most healthcare projects are, at heart, integration projects.",
        ],
        rules: [
          "Identify which user type each feature serves",
          "Assume your system integrates with others",
          "Design for busy clinicians",
        ],
      },
      {
        key: "privacy",
        title: "Patient data and privacy",
        minutes: 7,
        body: [
          "Health information is a special category of personal data: HIPAA protects PHI (protected health information) in the US, GDPR in the EU, and Decree 13/2023 in Vietnam treats health data as sensitive personal data.",
          "Apply 'minimum necessary': access only what the task needs. Every access to patient records is usually audit-logged, and customers review those logs.",
          "Never use real patient data for development or testing. Use de-identified or synthetic data, and never export patient lists, even to debug.",
        ],
        rules: [
          "Minimum necessary access, always logged",
          "Never export patient data to debug",
          "Use de-identified or synthetic test data",
        ],
      },
      {
        key: "interop",
        title: "Interoperability standards",
        minutes: 6,
        body: [
          "HL7 v2 messages still carry much hospital traffic. FHIR is the modern REST/JSON standard, with resources such as Patient, Appointment and Observation. DICOM is used for medical images, and ICD-10 for diagnosis codes.",
          "Many bugs come from mismatched formats between systems: phone numbers, dates, time zones, codes. Validate inputs, log rejections, and never drop a record silently.",
          "When an integration fails, find which system changed and what the data looks like on both sides before changing code.",
        ],
        rules: [
          "Validate and log; never drop records silently",
          "Compare data on both sides of an integration",
          "Prefer standard formats (FHIR, ICD-10)",
        ],
      },
      {
        key: "safety",
        title: "Clinical safety and reliability",
        minutes: 5,
        body: [
          "If software can influence diagnosis or treatment, it may be a medical device, and IEC 62304 then defines its development lifecycle. Even non-device software (reminders, booking) affects care if it fails.",
          "Fixes in production that touch patient data, such as resending messages or bulk updates, need approval and a rollback plan. Duplicate or wrong messages to patients are incidents.",
          "Escalate anything that touches patient data or clinical workflows before acting.",
        ],
        rules: [
          "Escalate before touching patient data in production",
          "Every bulk action needs approval and a rollback plan",
          "A wrong message to a patient is an incident",
        ],
      },
    ],
    glossary: [
      { term: "PHI", meaning: "Protected health information (HIPAA)" },
      { term: "EHR / EMR", meaning: "Electronic health / medical record" },
      { term: "HL7 v2", meaning: "Widely used hospital messaging standard" },
      { term: "FHIR", meaning: "Modern REST/JSON interoperability standard" },
      { term: "DICOM", meaning: "Medical imaging format and protocol" },
      { term: "ICD-10", meaning: "International diagnosis coding system" },
      { term: "IEC 62304", meaning: "Lifecycle standard for medical device software" },
      { term: "De-identification", meaning: "Removing identifiers so data can't be linked to a patient" },
    ],
    clientQuestions: [
      "Which systems send and receive this data, and in which format?",
      "Who may see this information: clinicians, admin staff or patients?",
      "Can we get de-identified samples to reproduce the problem?",
      "Who must approve changes that touch patient records or messages?",
    ],
    scenarioSlugs: ["b3-healthcare-reminders"],
    quiz: [
      {
        id: "hc1",
        lessonKey: "privacy",
        prompt: "Reminders aren't reaching patients. What's the right way to investigate?",
        options: [
          "Export all patient phone numbers to Excel and check them",
          "Use de-identified samples and logs, and ask the client for approved access",
          "Text a few patients from your own phone to test",
          "Resend every reminder from production",
        ],
        answer: 1,
        explanation: "Minimum necessary, de-identified data and approved access.",
      },
      {
        id: "hc2",
        lessonKey: "interop",
        prompt:
          "Which standard is the modern REST/JSON way to exchange records such as Patient and Appointment?",
        options: ["FHIR", "DICOM", "MISRA", "ISO 20022"],
        answer: 0,
        explanation: "FHIR models healthcare data as REST resources.",
      },
      {
        id: "hc3",
        lessonKey: "interop",
        prompt: "An integration rejects some records. What should the code do?",
        options: [
          "Skip them silently to keep the job fast",
          "Validate, log each rejection and alert, never drop silently",
          "Guess the missing values",
          "Delete the bad records from the source system",
        ],
        answer: 1,
        explanation: "Silent drops in healthcare can mean missed care.",
      },
      {
        id: "hc4",
        lessonKey: "safety",
        prompt: "Before running a bulk resend of patient messages in production you must…",
        options: [
          "Just run it at night when nobody notices",
          "Get approval, check for duplicates and have a rollback plan",
          "Ask the AI assistant if it's safe",
          "Run it twice to be sure",
        ],
        answer: 1,
        explanation: "Bulk actions on patient data need approval and a plan.",
      },
    ],
  },
  {
    key: "finance",
    name: "Finance",
    tagline: "Money correctness, approvals and audit trails",
    overview:
      "Finance customers include banks, payment providers, insurers and the finance departments of other companies (invoicing, approvals, accounting). Every number must be exact, every action must be auditable, and regulation shapes how systems are built.",
    lessons: [
      {
        key: "landscape",
        title: "The finance systems landscape",
        minutes: 5,
        body: [
          "Typical systems include core banking, payments and cards, lending, insurance policy and claims, ERP and accounting, and invoice processing with approval workflows.",
          "Users range from customers on mobile apps to operations staff, accountants, approvers and auditors. Each role has strict permissions.",
          "Batch processing (end-of-day, month-end close) is still central. Know when your system's cut-off times and freeze periods are.",
        ],
        rules: [
          "Know each role's permissions",
          "Know the cut-off times and month-end freezes",
          "Assume auditors will read your logs",
        ],
      },
      {
        key: "correctness",
        title: "Money correctness",
        minutes: 7,
        body: [
          "Never store money in floating point. Use decimal types or integer minor units (cents, or đồng, which has no minor unit in practice). Agree the rounding rules explicitly.",
          "Operations must be idempotent: retrying a payment request must not charge twice. Use idempotency keys and unique constraints.",
          "Double-entry bookkeeping and reconciliation catch errors: every movement has two sides, and totals must match between systems every day.",
        ],
        rules: [
          "Decimals or minor units, never floats",
          "Idempotency keys on every money-moving call",
          "Reconcile totals between systems",
        ],
      },
      {
        key: "regulation",
        title: "Regulation, controls and audit",
        minutes: 7,
        body: [
          "PCI DSS protects card data: never log or store full card numbers (PANs) or CVV codes. KYC (know your customer) and AML (anti-money laundering) rules drive onboarding and monitoring features.",
          "Internal controls such as segregation of duties and maker-checker mean the person who creates a payment or invoice can't also approve it. Approval thresholds decide who must sign off on what.",
          "Every change to financial data needs an audit trail: who, what, when, old value and new value. In Vietnam, banks also follow State Bank IT security rules (Circular 09/2020/TT-NHNN).",
        ],
        rules: [
          "Never log card numbers or CVV",
          "Maker-checker: creators can't approve their own items",
          "Audit every change: who, what, when, before and after",
        ],
      },
      {
        key: "edges",
        title: "Edge cases that matter",
        minutes: 5,
        body: [
          "Finance requirements hide in edge cases: partial payments, refunds and reversals, foreign currency and exchange rates, time zones around cut-off, duplicate invoices and approval delegation while someone is on leave.",
          "Approval rules change often ('anything over 50 million VND now needs the CFO'). Ask for the full approval matrix, not just the example.",
          "Test with realistic amounts, including zero, negative, very large and rounding boundaries.",
        ],
        rules: [
          "Ask for the full approval matrix",
          "Test zero, negative, huge and rounding cases",
          "Ask about refunds, reversals and currencies",
        ],
      },
    ],
    glossary: [
      { term: "PCI DSS", meaning: "Security standard for handling card data" },
      { term: "PAN", meaning: "Primary account number: the card number" },
      { term: "KYC / AML", meaning: "Know your customer / anti-money laundering" },
      { term: "Maker-checker", meaning: "One person creates, a different person approves" },
      { term: "Segregation of duties", meaning: "Splitting critical tasks so no one person controls them" },
      { term: "Reconciliation", meaning: "Matching records between systems to find discrepancies" },
      { term: "Idempotency", meaning: "Repeating a request has the same effect as doing it once" },
      { term: "ISO 20022", meaning: "Global standard for financial messages" },
    ],
    clientQuestions: [
      "What is the full approval matrix: amounts, roles and delegation?",
      "What happens on refunds, reversals and partial payments?",
      "Which currencies and rounding rules apply?",
      "What audit trail do your auditors expect?",
    ],
    scenarioSlugs: ["b2-business-invoice-approval"],
    quiz: [
      {
        id: "fi1",
        lessonKey: "correctness",
        prompt: "How should an invoice amount be stored?",
        options: [
          "As a JavaScript float",
          "As a decimal type or integer minor units",
          "As a string with the currency symbol",
          "Rounded to the nearest thousand",
        ],
        answer: 1,
        explanation: "Floats cause rounding errors. Use decimals or minor units.",
      },
      {
        id: "fi2",
        lessonKey: "regulation",
        prompt: "An accountant creates an invoice for 80 million VND. Who can approve it?",
        options: [
          "The same accountant, to save time",
          "A different person with the authority set by the approval matrix",
          "Anyone in the team",
          "The AI assistant",
        ],
        answer: 1,
        explanation: "Maker-checker and the approval matrix decide who approves.",
      },
      {
        id: "fi3",
        lessonKey: "regulation",
        prompt: "Which of these must never appear in application logs?",
        options: [
          "The request ID",
          "A full card number (PAN) and CVV",
          "The HTTP status code",
          "The approver's role",
        ],
        answer: 1,
        explanation: "PCI DSS forbids logging card numbers and CVV.",
      },
      {
        id: "fi4",
        lessonKey: "correctness",
        prompt: "A payment request times out and the client retries. How do you avoid charging twice?",
        options: [
          "Hope the network is fast",
          "Use an idempotency key so repeats are recognised",
          "Charge again and refund later",
          "Disable retries everywhere",
        ],
        answer: 1,
        explanation: "Idempotency keys make retries safe.",
      },
    ],
  },
  {
    key: "retail",
    name: "Retail & e-commerce",
    tagline: "Stores, online shops, peaks and permissions",
    overview:
      "Retail customers run stores, online shops, warehouses and loyalty programmes. Store managers, regional managers and head office all need data, but with very different permissions. Peaks such as Tết, promotions and sale days put systems under heavy load.",
    lessons: [
      {
        key: "landscape",
        title: "The retail systems landscape",
        minutes: 5,
        body: [
          "Typical systems include POS (point of sale), e-commerce storefronts, OMS (order management), inventory and WMS (warehouse), loyalty, and reporting/BI for managers.",
          "Users include store staff, store managers, regional managers, head office and online shoppers. Many requests start from a manager who wants a report or a download.",
          "Data flows overnight in batches: today's sales usually reach reports tomorrow morning.",
        ],
        rules: [
          "Ask which role the feature is for",
          "Know when data arrives (batch timing)",
          "Reports are features too: clarify what's in them",
        ],
      },
      {
        key: "permissions",
        title: "Data and permissions",
        minutes: 6,
        body: [
          "A store manager should only see their own store; a regional manager sees their region; head office sees everything. These rules must be enforced on the server, never only by hiding buttons.",
          "Customer data (names, phones, addresses, loyalty history) is personal data. Payments fall under PCI DSS.",
          "AI-generated code often forgets access checks or builds SQL by string concatenation. Check every query.",
        ],
        rules: [
          "Enforce store/region permissions server-side",
          "Treat loyalty and customer data as personal data",
          "Check AI code for injection and missing access checks",
        ],
      },
      {
        key: "peaks",
        title: "Peaks and operations",
        minutes: 5,
        body: [
          "Promotions, Tết and sale days can multiply traffic many times over. Caching, queues and graceful degradation matter more than clever features.",
          "Many retail incidents happen at night when batch jobs run, or on the morning after a change. Know who's on call and how to roll back.",
          "Never 'quick fix' production during a peak without approval.",
        ],
        rules: [
          "Design for peak, not average",
          "Know the batch schedule and rollback plan",
          "No unapproved changes during peaks",
        ],
      },
      {
        key: "localisation",
        title: "Localisation and data quality",
        minutes: 5,
        body: [
          "Vietnamese text breaks naive code: store names such as 'Đà Lạt' need UTF-8 end to end, including file names, CSV exports and HTTP headers.",
          "VND has no decimals in practice, so format amounts accordingly. Product codes (SKUs), barcodes and units vary between suppliers.",
          "When a report 'is broken', check the input data and encoding before blaming the code.",
        ],
        rules: [
          "UTF-8 everywhere, including file names",
          "Format VND without decimals",
          "Check the data and encoding before the code",
        ],
      },
    ],
    glossary: [
      { term: "POS", meaning: "Point of sale: the store checkout system" },
      { term: "SKU", meaning: "Stock-keeping unit: a product code" },
      { term: "OMS", meaning: "Order management system" },
      { term: "WMS", meaning: "Warehouse management system" },
      { term: "Omnichannel", meaning: "Selling consistently across stores, web and app" },
      { term: "GMV", meaning: "Gross merchandise value: total sales value" },
      { term: "PII", meaning: "Personally identifiable information" },
    ],
    clientQuestions: [
      "Which report or data exactly, and for which role?",
      "Who may see which stores or regions?",
      "Which format do users need, and how often?",
      "When are the next peak periods or freezes?",
    ],
    scenarioSlugs: ["b1-retail-sales-report", "b2-retail-scope-change", "b3-retail-broken-report"],
    quiz: [
      {
        id: "rt1",
        lessonKey: "permissions",
        prompt: "How should 'store managers only see their own store' be enforced?",
        options: [
          "Hide other stores in the dropdown",
          "Check the manager's store on the server for every request",
          "Ask managers not to look",
          "Use a different colour for other stores",
        ],
        answer: 1,
        explanation: "Access rules must be enforced server-side.",
      },
      {
        id: "rt2",
        lessonKey: "localisation",
        prompt: "Downloads fail only for the Đà Lạt store. What's the likely cause to check first?",
        options: [
          "The store is closed",
          "Non-ASCII characters in the file name or header encoding",
          "The managers' laptops are too old",
          "The database is full",
        ],
        answer: 1,
        explanation: "Diacritics in file names or headers are a classic encoding bug.",
      },
      {
        id: "rt3",
        lessonKey: "peaks",
        prompt: "It's the week before Tết and a client asks for an urgent production tweak. What do you do?",
        options: [
          "Deploy it straight away",
          "Raise the risk, follow change approval and confirm a rollback plan",
          "Do it at night without telling anyone",
          "Ignore the request",
        ],
        answer: 1,
        explanation: "Peaks raise the risk. Follow change approval.",
      },
      {
        id: "rt4",
        lessonKey: "landscape",
        prompt: "When does today's store sales data usually appear in reports?",
        options: [
          "Instantly, always",
          "Usually the next morning, after overnight batch jobs",
          "Only at month end",
          "Never",
        ],
        answer: 1,
        explanation: "Retail reporting usually runs on overnight batches.",
      },
    ],
  },
];

export function getDomain(key: string | null | undefined): DomainTrack | undefined {
  return DOMAINS.find((d) => d.key === key);
}

/** Lesson keys are namespaced so security and domain progress can share one table. */
export const lessonId = (track: "security" | DomainKey, lessonKey: string) => `${track}:${lessonKey}`;
export const quizId = (track: "security" | DomainKey) => `${track}:quiz`;
