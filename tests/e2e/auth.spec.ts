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
