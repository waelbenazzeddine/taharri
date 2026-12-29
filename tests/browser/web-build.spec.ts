import { expect, test } from "@playwright/test";

const WEB_URL = "http://127.0.0.1:4174/";

test("code-split web build defers heavy market/locale chunks, honors strict CSP, and exposes offline download", async ({
  page,
}) => {
  const errors: string[] = [];
  const requested: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    if (/^https?:/.test(request.url())) requested.push(request.url());
  });

  await page.goto(WEB_URL);
  await expect(
    page.getByRole("heading", { name: "Choose the period" }),
  ).toBeVisible();

  // Verify zero external requests and zero heavy data / unused locale chunks on initial landing.
  expect(requested.every((url) => url.startsWith(WEB_URL))).toBe(true);
  expect(requested.some((url) => /nbu-metals/.test(url))).toBe(false);
  expect(requested.some((url) => /ecb-(?:gbp|cad|chf)/.test(url))).toBe(false);
  expect(requested.some((url) => /assets\/(?:fr|ar)-/.test(url))).toBe(false);

  // Verify offline singlefile download link in footer.
  const offlineLink = page.getByRole("link", { name: "Offline HTML" });
  await expect(offlineLink).toHaveAttribute("href", "./taharri-offline.html");
  await expect(offlineLink).toHaveAttribute("download", "taharri-offline.html");

  // Clicking Try an example lazily loads primary market snapshots + worker under strict CSP.
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(page.locator(".total")).toBeVisible();
  expect(requested.some((url) => /nbu-metals/.test(url))).toBe(true);
  expect(requested.some((url) => /ecb-usd/.test(url))).toBe(true);

  // Switching to French and Arabic lazily loads locale chunks and recalculates without errors.
  await page.locator("#language-control").selectOption("fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    "La comparaison n’a pas abouti",
  );
  expect(requested.some((url) => /assets\/fr-/.test(url))).toBe(true);

  await page.locator("#language-control").selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("لم تكتمل المقارنة");
  expect(requested.some((url) => /assets\/ar-/.test(url))).toBe(true);

  // Starting a GBP session lazily loads ecb-gbp without loading cad or chf.
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#language-control").selectOption("en");
  await page.getByRole("button", { name: "Clear session" }).click();
  await page.getByLabel("Calculation currency").selectOption("GBP");
  await page.getByLabel("First date or year").fill("2024-07-08");
  await page.getByLabel("Review through").fill("2025-06-27");
  await page.getByRole("button", { name: "Continue to savings" }).click();
  await page.getByRole("button", { name: "Continue to payments" }).click();
  await expect(page.locator("main")).toContainText("ECB GBP/EUR");
  expect(requested.some((url) => /ecb-gbp/.test(url))).toBe(true);
  expect(requested.some((url) => /ecb-(?:cad|chf)/.test(url))).toBe(false);

  expect(errors).toEqual([]);
});
