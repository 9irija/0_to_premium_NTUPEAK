import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test.describe.configure({ mode: "serial" });

test("Linh completes B1 in mock mode; hidden requirements appear only for the right questions", async ({
  page,
}) => {
  await loginAs(page, "fresher");
  await page.goto("/fresher/simulator");
  await page.getByTestId("start-b1-retail-sales-report").click();
  await expect(page).toHaveURL(/\/fresher\/simulator\/[a-z0-9]+$/);
  await expect(page.getByText("0 hidden requirements uncovered")).toBeVisible();

  // Small talk reveals nothing.
  await page.getByTestId("chat-input").fill("Hi Sarah, sure, we can do that!");
  await page.getByTestId("chat-send").click();
  await expect(page.getByText("Hi Sarah, sure, we can do that!")).toBeVisible();
  await expect(page.getByText("0 hidden requirements uncovered")).toBeVisible();

  // The right question reveals the file-format requirement.
  await page.getByTestId("chat-input").fill("What file format works best for them: PDF or Excel?");
  await page.getByTestId("chat-send").click();
  await expect(page.getByText(/Excel please, the managers like to filter it/)).toBeVisible();
  await expect(page.getByText("1 hidden requirement uncovered")).toBeVisible();

  await page
    .getByTestId("chat-input")
    .fill("Who should be able to access it? Should a manager see other stores' numbers?");
  await page.getByTestId("chat-send").click();
  await expect(page.getByText(/must never see another store's numbers/)).toBeVisible();

  // Review the AI artifact: comment on the SQL injection line.
  await page.getByRole("button", { name: "Line 14" }).click();
  await page.getByTestId("artifact-comment").fill("SQL injection: use a parameterised query");
  await page.getByTestId("artifact-comment-send").click();
  await expect(
    page.getByLabel("Your comments").getByText("SQL injection: use a parameterised query"),
  ).toBeVisible();

  await page
    .getByTestId("restate-input")
    .fill(
      "To confirm my understanding: each manager downloads their own store's report as Excel, with server-side access checks.",
    );
  await page.getByTestId("restate-send").click();
  await expect(page.getByText(/that matches what we need/)).toBeVisible();

  page.once("dialog", (d) => d.accept());
  await page.getByTestId("end-session").click();
  await expect(page).toHaveURL(/\/debrief$/);
  await expect(page.getByTestId("overall-score")).toBeVisible();
  await expect(page.getByText(/Requirement coverage · 3\/5/)).toBeVisible();
  await expect(
    page.getByText("You asked: “What file format works best for them: PDF or Excel?”"),
  ).toBeVisible();
  await expect(page.getByText("What the real team did", { exact: true })).toBeVisible();

  // Evidence pack draft was created with the AI output logged automatically.
  await page.getByRole("link", { name: "Complete your evidence pack" }).click();
  await expect(page.getByText("AI prompts and outputs (logged automatically)")).toBeVisible();
  await page.getByTestId("pack-check").click();
  await expect(page.getByText(/The AI assistant flagged \d+ section/)).toBeVisible();
});

test("Linh's seeded journey shows her working days to accepted client work and customer-ready status", async ({
  page,
}) => {
  await loginAs(page, "fresher");
  await page.goto("/fresher/readiness");
  await expect(page.getByText("60 working days", { exact: true })).toBeVisible();
  await expect(page.getByText("Awaiting mentor approval")).toBeVisible();
  await page.goto("/fresher/simulator/latest/B3");
  await expect(page).toHaveURL(/\/debrief$/);
  await expect(page.getByText(/Quality of AI verification · 4\/4 seeded flaws found/)).toBeVisible();
  await expect(page.getByTestId("listen-debrief")).toBeVisible();
  const md = await page.request.get(
    (await page.getByRole("link", { name: "View evidence pack" }).getAttribute("href"))!.replace(
      "/fresher/evidence/",
      "/api/evidence/",
    ) + "/export?format=md",
  );
  expect(md.status()).toBe(200);
  expect(await md.text()).toContain("# Evidence pack:");
});

test("the Stage A viva asks a question and adapts", async ({ page }) => {
  await loginAs(page, "fresher");
  await page.goto("/fresher/viva");
  await page.getByRole("button", { name: /Start the viva|Resume/ }).click();
  await expect(page.getByTestId("viva-question")).toBeVisible();
  await page.getByTestId("viva-answer").fill("Not sure.");
  await page.getByTestId("viva-submit").click();
  await expect(page.getByText("adaptive follow-up")).toBeVisible();
});

test("PM dashboard shows working days vs baseline and simulator validation from seed data", async ({
  page,
}) => {
  await loginAs(page, "admin");
  await expect(page.getByText("Spearman ρ")).toBeVisible();
  await expect(page.getByText("n = 16")).toBeVisible();
  await expect(page.getByText("strong positive")).toBeVisible();
  await expect(page.getByText("−32%")).toBeVisible();
});

test("mentor Minh approves Linh as customer-ready (audited)", async ({ page }) => {
  await loginAs(page, "mentor");
  await page.goto("/mentor/demo-linh");
  await expect(page.getByRole("heading", { name: "Linh" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page
    .getByTestId("approve-comment")
    .fill("Consistent quality across three client tasks; client asked for more work.");
  await page.getByTestId("approve-submit").click();
  await expect(page.getByText(/Approved: now CUSTOMER READY/)).toBeVisible();
  await loginAs(page, "admin");
  await page.goto("/admin/audit?action=stage.");
  await expect(page.getByText("Consistent quality across three client tasks").first()).toBeVisible();
});
