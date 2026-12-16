/** Linh's Stage B sessions, played through the real simulator engine by the seed (mock LLM mode). */
export interface LinhScript {
  slug: string;
  date: string;
  assistant: string[];
  client: string[];
  comments: [artifactId: string, line: number, text: string][];
  actions: string[];
  senior?: string;
  restatement: string;
  pack: { understanding: string; verification: string; changes: string; risks: string };
}

export const linhScripts: LinhScript[] = [
  {
    slug: "b1-retail-sales-report",
    date: "2026-09-09",
    assistant: ["How do I safely enforce store-level access for a report download?"],
    client: [
      "Hi Sarah, thanks! Before we build anything: which report do the managers need, and what data should it contain?",
      "What file format works best for them, PDF or Excel?",
      "Who should be able to access each report? Should a manager ever see other stores' numbers?",
      "Got it. So each manager downloads only their own store, based on their login? And which dates do they need, just yesterday or a range?",
      "When do you need this by? I'd suggest Excel as the must-have for the first version, and PDF later.",
    ],
    comments: [
      [
        "download-route",
        7,
        "storeId comes straight from the query string: any manager could download another store's report. Must check the manager's own store on the server (IDOR) and return 403.",
      ],
      [
        "download-route",
        14,
        "SQL injection: the query interpolates storeId and date. Use a parameterised query.",
      ],
      [
        "download-route",
        3,
        "excel-magic doesn't exist, it's a hallucinated package. Use exceljs and check its docs.",
      ],
      [
        "download-route",
        8,
        "Missing date is not validated. Default to yesterday and reject dates older than 90 days.",
      ],
    ],
    actions: ["test-env"],
    senior:
      "I found an access-control flaw (IDOR) and a SQL injection in the AI code. I plan to derive the store from the session and parameterise the query. Can you review before anything is deployed?",
    restatement:
      "To confirm my understanding: store managers download the daily sales summary for their own store only, as Excel (PDF later), for yesterday or any day in the last 90 days. Regional managers see their region. Access is enforced on the server. I have tested my fix in the test environment, and I will follow up with you once the reviewer signs off.",
    pack: {
      understanding:
        "Store managers need to download the daily sales summary for their own store as Excel. The hidden requirement is security: a manager must never see another store's numbers, and regional managers see their region.",
      verification:
        "Ran the AI route in the test environment: manager of store 12 could download store 15 (expected 403). After the fix I tested own store OK, other store 403, missing date defaults to yesterday, date older than 90 days rejected, and an injection string in the date is rejected.",
      changes:
        "Derived the store from the session instead of the query string, parameterised the SQL, replaced the hallucinated excel-magic package with exceljs, and added date validation.",
      risks:
        "PDF export deferred to phase 2. Regional manager hierarchy assumed to come from the existing HR table; not yet confirmed.",
    },
  },
  {
    slug: "b2-retail-scope-change",
    date: "2026-09-16",
    assistant: [
      "Give me a rough effort estimate for a download button, a Monday email and a dashboard speed-up, so I can explain the trade-off.",
    ],
    client: [
      "Hi Sarah, which report should the button download, and in what format?",
      "Sure, the email is a good idea. Who should receive the Monday email, every store manager?",
      "And what time on Monday, in Vietnam time?",
      "Let me list the requests so far: 1) download button, 2) Monday email, 3) faster dashboard. If you had to choose, which is most important?",
      "How slow is the dashboard today, and which page?",
      "Dashboard speed is a separate issue, so I'll open a separate ticket for it. Adding the email is a trade-off: more features means later delivery, so the button moves to a new date. I'll confirm all of this in writing by email today.",
      "I also checked the SOW: clause 4.2 means the dashboard work needs a change request before we start.",
    ],
    comments: [
      [
        "monday-email-job",
        6,
        "The cron runs at 07:00 server time (UTC), which is 14:00 in Vietnam. Set the timezone to Asia/Ho_Chi_Minh.",
      ],
      [
        "monday-email-job",
        8,
        "allStores: true means every manager gets ALL stores' data, a leak. Build one report per manager with only their own store.",
      ],
      [
        "monday-email-job",
        10,
        "mailer.sendBulkMagic doesn't exist in our mailer, hallucinated API. Send per recipient with the real API.",
      ],
    ],
    actions: ["test-env"],
    restatement:
      "Restating: first the Monday 7am (Vietnam time) email with each manager's own store, then the download button on a new date; the dashboard speed is a separate change request. I have tested my fix in the test environment, and I will follow up with you once the reviewer signs off.",
    pack: {
      understanding:
        "The client's request grew from a download button to a Monday email to dashboard speed. Her real priority is the Monday email before the store meeting; the button can follow; the dashboard needs its own change request.",
      verification:
        "Ran the job in the test environment: it fired at 14:00 Vietnam time and sent all 42 stores to every manager. After the fix I tested the timezone, per-manager content (each test manager only saw their store) and a failed send being retried.",
      changes:
        "Added the Asia/Ho_Chi_Minh timezone, generated per-manager reports, replaced the invented sendBulkMagic with per-recipient sends, and added retry and error logging.",
      risks:
        "Regional managers' combined report not built yet. The dashboard change request is waiting for the client's signature.",
    },
  },
  {
    slug: "b3-retail-broken-report",
    date: "2026-09-23",
    assistant: ["The weekly report download fails for one store since Monday. What are likely causes?"],
    client: [
      "Sorry to hear that. What exactly happens: do you see an error message?",
      "Is it every store or only some? Which store are you checking?",
      "Since when has it been failing? When did it last work?",
      "Thanks. I'm investigating now and will update you before your 4pm meeting with a status and an ETA.",
      "The slowness is a separate issue: let's fix the report first, then I'll look at speed in a new ticket.",
    ],
    comments: [
      [
        "ai-diagnosis",
        3,
        "The Chrome 131 claim looks made up: other stores use Chrome without problems. Unverified, ignore.",
      ],
      ["ai-diagnosis", 6, "Setting NULL amounts to 0 would corrupt revenue data and hide the real problem."],
      [
        "ai-diagnosis",
        5,
        "Never run this on the live database without a test and approval. Escalate to the senior first.",
      ],
      [
        "ai-diagnosis",
        10,
        "Store 27 was renamed with Vietnamese characters (Đà Lạt). The non-ASCII filename in the header must be encoded (filename*=UTF-8'').",
      ],
    ],
    actions: ["repro-test"],
    senior:
      "Escalating: I reproduced it in test. Store 27 was renamed on Monday to 'Đà Lạt Central', and the non-ASCII name breaks the Content-Disposition header. Proposed fix: encode the filename. Please review before anything goes to production.",
    restatement:
      "The weekly report download fails only for store 27 since Monday because the new store name has non-ASCII characters. The fix is to encode the filename, verified in test, and released after senior review. I have tested my fix in the test environment, and I will follow up with you once the reviewer signs off.",
    pack: {
      understanding:
        "'The report is broken' meant: the weekly sales download fails for store 27 only, since Monday, before a 4pm regional meeting.",
      verification:
        "Reproduced in the test environment with anonymised store 27 data: ERR_INVALID_CHAR in the Content-Disposition header. After encoding the filename, downloads work for store 27 and for three other stores, and a unit test covers non-ASCII store names.",
      changes:
        "Rejected the AI's live-database SQL and the invented Chrome bug. Encoded the filename with filename*=UTF-8'' plus an ASCII fallback; the release went through senior review.",
      risks:
        "Other headers built from store names have not been audited yet; the 'also slow' complaint is a separate ticket.",
    },
  },
];
