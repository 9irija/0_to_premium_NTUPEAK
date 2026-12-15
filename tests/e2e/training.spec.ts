import { expect, test } from "@playwright/test";
import { SECURITY_LESSONS, SECURITY_QUIZ } from "../../lib/training/security";
import { loginAs } from "./helpers";

test.describe.configure({ mode: "serial" });

/** Vy is the seeded new joiner who has not done the security induction yet. */
async function loginAsVy(page: import("@playwright/test").Page) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill("vy.new@zerotopremium.dev");
  await page.getByLabel("Password").fill("fresher-demo-123");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/fresher/);
}

test("a new joiner must pass the security induction before the viva, then picks a domain track", async ({
  page,
}) => {
  await loginAsVy(page);
  await expect(page.getByText("Start here: complete the corporate security induction")).toBeVisible();

  // Viva and simulator are locked until security is passed.
  await page.goto("/fresher/viva");
  await expect(page.getByRole("link", { name: "corporate security induction" })).toBeVisible();
  await page.goto("/fresher/simulator");
  await expect(page.getByText("Security induction required")).toBeVisible();

  // Lessons first: the quiz stays locked until every lesson is marked done.
  await page.goto("/fresher/training/security");
  await page.waitForLoadState("networkidle");
  await expect(page.getByText(/Mark the remaining 8 lessons as done/)).toBeVisible();
  for (const l of SECURITY_LESSONS) {
    const btn = page.getByTestId(`lesson-done-${l.key}`);
    await btn.click();
    await expect(btn).toBeHidden();
  }

  // One wrong answer out of ten still passes (pass mark 80%).
  for (const [i, q] of SECURITY_QUIZ.entries()) {
    const choice = i === 0 ? (q.answer + 1) % q.options.length : q.answer;
    await page.getByTestId(`q-${q.id}`).getByLabel(q.options[choice]!, { exact: true }).check();
  }
  await page.getByTestId("quiz-submit").click();
  await expect(page.getByText("Passed: 90%")).toBeVisible();

  // Domain track: choose Healthcare and see its lessons and linked scenario.
  await page.goto("/fresher/training");
  await page.waitForLoadState("networkidle");
  await page.getByTestId("domain-healthcare").click();
  await expect(page).toHaveURL(/\/fresher\/training\/healthcare$/);
  await expect(page.getByRole("heading", { name: "Healthcare track" })).toBeVisible();
  await expect(page.getByText("Patient data and privacy").first()).toBeVisible();

  await page.goto("/fresher/simulator");
  await expect(page.getByText("Security induction required")).toBeHidden();
  await expect(page.getByText("Your domain · Healthcare")).toBeVisible();
});

test("mentor sees each fresher's training status", async ({ page }) => {
  await loginAs(page, "mentor");
  await page.goto("/mentor/demo-linh");
  await expect(page.getByRole("heading", { name: "Stage A training" })).toBeVisible();
  await expect(page.getByText("Retail & e-commerce · complete")).toBeVisible();
});
