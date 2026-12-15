import { expect, type Page } from "@playwright/test";

export async function loginAs(page: Page, who: "fresher" | "mentor" | "admin") {
  const creds = {
    fresher: ["linh@zerotopremium.dev", "linh-demo-123"],
    mentor: ["minh@zerotopremium.dev", "minh-demo-123"],
    admin: ["admin@zerotopremium.dev", "admin-demo-123"],
  }[who];
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email").fill(creds[0]!);
  await page.getByLabel("Password").fill(creds[1]!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`/${who === "fresher" ? "fresher" : who === "mentor" ? "mentor" : "admin"}`),
  );
}
