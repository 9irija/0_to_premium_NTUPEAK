import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for Linh's journey. They run against a freshly seeded database in mock LLM mode
 * (no API keys). Locally: `npm run db:seed && npm run test:e2e` (reuses a running `npm run dev`).
 */
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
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
    command: "npm run dev",
    url: "http://localhost:3000/api/health",
    reuseExistingServer: true,
    timeout: 240_000,
  },
});
