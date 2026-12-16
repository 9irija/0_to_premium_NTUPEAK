import { expect, test } from "@playwright/test";
import { loginAs } from "./helpers";

test("each demo account sees its role's dashboard", async ({ page }) => {
  await loginAs(page, "fresher");
  await expect(page.getByRole("heading", { name: "Hi Linh" })).toBeVisible();
  await loginAs(page, "mentor");
  await expect(page.getByRole("heading", { name: /Mentor dashboard/ })).toBeVisible();
  await loginAs(page, "admin");
  await expect(page.getByRole("heading", { name: "Programme analytics" })).toBeVisible();
});

test("role-based access control redirects to the user's own area", async ({ page }) => {
  await loginAs(page, "fresher");
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/fresher$/);
  await page.goto("/mentor");
  await expect(page).toHaveURL(/\/fresher$/);
  const res = await page.request.get("/api/evidence/does-not-exist/export");
  expect(res.status()).toBe(404);
});

test("wrong password is rejected", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("linh@zerotopremium.dev");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Invalid email or password.")).toBeVisible();
});

test("one-click demo buttons sign in, including the struggling fresher", async ({ page }) => {
  const cases = [
    ["demo-fresher", /\/fresher/, "Hi Linh"],
    ["demo-mentor", /\/mentor/, /Mentor dashboard/],
    ["demo-admin", /\/admin/, "Programme analytics"],
    ["demo-struggling", /\/fresher/, /Hi Tran Minh Tuan|Hi Tuan/],
  ] as const;
  for (const [id, url, heading] of cases) {
    await page.context().clearCookies();
    await page.goto("/login");
    await page.getByTestId(id).click();
    await expect(page).toHaveURL(url);
    await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
  }
});

test("mentor sees the negative example: Tuan's failed B1 session with its transcript", async ({ page }) => {
  await loginAs(page, "mentor");
  await expect(page.getByTestId("mentor-examples")).toBeVisible();
  await page.getByTestId("example-tuan").click();
  await expect(page).toHaveURL(/\/mentor\/judgements\//);
  await page.getByText(/Full transcript/).click();
  await expect(
    page.locator("details").getByText("I'll start building it right away.", { exact: false }).first(),
  ).toBeVisible();
  await expect(page.getByText(/not passed|D\b/).first()).toBeVisible();
});
