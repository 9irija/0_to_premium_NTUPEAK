import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for Linh's journey. They run against a freshly seeded database in mock LLM mode
 * (no API keys). Locally: `npm run db:seed && npm run test:e2e` (reuses a running `npm run dev`).
 */
const PORT = process.env.E2E_PORT ?? "3000";
const BASE_URL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    actionTimeout: 60_000,
    navigationTimeout: 120_000,
  },
  // PW_CHANNEL=chrome or msedge uses an installed browser (handy when policy blocks downloaded binaries).
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
      },
    },
  ],
  webServer: {
    // E2E_PORT=3100 runs a separate test server (own build folder) beside your own `npm run dev`.
    command: PORT === "3000" ? "npm run dev" : `npm run dev -- --port ${PORT}`,
    url: `${BASE_URL}/api/health`,
    // Tests assert the deterministic mock replies, so the test server never calls a real LLM.
    env: { LLM_PROVIDER: "mock", ...(PORT === "3000" ? {} : { NEXT_DIST_DIR: ".next-e2e" }) },
    reuseExistingServer: true,
    timeout: 240_000,
  },
});
