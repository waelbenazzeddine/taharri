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
    page.getByRole("heading", { name: "When did this start?" }),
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

  // Completing the fast 3-click onboarding lazily loads primary market snapshots + worker under strict CSP.
  await page.getByLabel("When savings first reached Nisab").fill("2024-07-08");
  await page.getByLabel("Review up to").fill("2025-06-27");
  await page.getByRole("button", { name: "Next: enter savings" }).click();
  await page.getByLabel("Savings amount (EUR)").fill("8000");
  await page.getByRole("button", { name: "Save savings" }).click();
  await page.getByRole("button", { name: "Next: past payments" }).click();
  await page.getByRole("button", { name: "No payments, see estimate" }).click();
  await expect(page.locator(".total")).toHaveText("EUR 200.00");
  expect(requested.some((url) => /nbu-metals/.test(url))).toBe(true);
  expect(requested.some((url) => /ecb-usd/.test(url))).toBe(true);

  // Switching to French and Arabic lazily loads locale chunks and recalculates without errors.
  await page.locator("#language-control").selectOption("fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    "Impossible de terminer la comparaison",
  );
  expect(requested.some((url) => /assets\/fr-/.test(url))).toBe(true);

  await page.locator("#language-control").selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    "تعذّر إكمال مقارنة السيناريوهات",
  );
  expect(requested.some((url) => /assets\/ar-/.test(url))).toBe(true);

  // Starting a GBP session lazily loads ecb-gbp without loading cad or chf.
  await page.locator("#language-control").selectOption("en");
  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByRole("button", { name: "Yes, start over" }).click();
  await page.getByLabel("Calculation currency").selectOption("GBP");
  await page.getByLabel("When savings first reached Nisab").fill("2024-07-08");
  await page.getByLabel("Review up to").fill("2025-06-27");
  await page.getByRole("button", { name: "Next: enter savings" }).click();
  await page.getByRole("button", { name: "Next: past payments" }).click();
  await page.locator(".market-panel > summary").click();
  await expect(page.locator("main")).toContainText("ECB GBP/EUR");
  expect(requested.some((url) => /ecb-gbp/.test(url))).toBe(true);
  expect(requested.some((url) => /ecb-(?:cad|chf)/.test(url))).toBe(false);

  expect(errors).toEqual([]);
});
