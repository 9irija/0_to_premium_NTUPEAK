import { expect, test, type Page } from "@playwright/test";
import { loginAs } from "./helpers";

test.describe.configure({ mode: "serial" });

/**
 * Headless browsers have no microphone, so this replaces the Web Speech API with a fake that
 * "hears" a phrase: first an interim (partial) result, then the final transcript.
 */
async function fakeMicrophone(page: Page) {
  await page.addInitScript(() => {
    class FakeRecognition {
      lang = "";
      continuous = false;
      interimResults = false;
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        const text = (window as unknown as { __heard: string }).__heard;
        const result = (transcript: string, isFinal: boolean) => ({
          resultIndex: 0,
          results: { length: 1, 0: { isFinal, 0: { transcript } } },
        });
        setTimeout(() => this.onresult?.(result(text.split(" ").slice(0, 3).join(" "), false)), 100);
        setTimeout(() => this.onresult?.(result(text, true)), 400);
      }
      stop() {
        setTimeout(() => this.onend?.(), 10);
      }
      abort() {
        this.onend?.();
      }
    }
    const w = window as unknown as Record<string, unknown>;
    w.SpeechRecognition = FakeRecognition;
    w.webkitSpeechRecognition = FakeRecognition;
    w.__heard = "each store manager downloads only their own store report as excel";
  });
}

test("freshers can speak their simulator messages and restatement instead of typing", async ({ page }) => {
  await fakeMicrophone(page);
  await loginAs(page, "fresher");
  await page.goto("/fresher/simulator");
  await page.getByTestId("start-b1-retail-sales-report").click();
  await expect(page).toHaveURL(/\/fresher\/simulator\/[a-z0-9]+$/);
  await page.waitForLoadState("networkidle");

  // Chat composer mic: the transcript lands in the message box, capitalised, ready to edit or send.
  await page.getByTestId("chat-dictate").click();
  await expect(page.getByTestId("chat-input")).toHaveValue(
    "Each store manager downloads only their own store report as excel",
  );
  await page.getByTestId("chat-dictate").click();

  // Restatement: "Say it out loud".
  await page.getByRole("button", { name: "Say it out loud" }).click();
  await expect(page.getByRole("button", { name: "Stop listening" })).toBeVisible();
  await expect(page.getByTestId("restate-input")).toHaveValue(
    "Each store manager downloads only their own store report as excel",
  );
  await page.getByRole("button", { name: "Stop listening" }).click();
  await expect(page.getByRole("button", { name: "Say it out loud" })).toBeVisible();
});

test("viva answers can be spoken, and the question can be read aloud", async ({ page }) => {
  await fakeMicrophone(page);
  await loginAs(page, "fresher");
  await page.goto("/fresher/viva");
  await page
    .getByRole("button", { name: /Start the viva/ })
    .or(page.getByRole("link", { name: "Resume" }))
    .click();
  await expect(page.getByTestId("viva-question")).toBeVisible();
  await expect(page.getByRole("button", { name: "Read the question aloud" })).toBeVisible();
  await expect(page.getByText(/never dictate real customer data/)).toBeVisible();

  // Typed and spoken text combine: dictation is appended to what is already there.
  await page.getByTestId("viva-answer").fill("My answer.");
  await page.getByTestId("viva-dictate").click();
  await expect(page.getByTestId("viva-answer")).toHaveValue(
    "My answer. Each store manager downloads only their own store report as excel",
  );
  await page.getByTestId("viva-dictate").click();
  await expect(page.getByTestId("viva-submit")).toBeEnabled();
});
