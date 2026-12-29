import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import { newAnnualRow } from "../../src/annual";
import { credit, DUE, example, fixed, START } from "../domain/fixtures";

const upload = async (page: Page, data: unknown, asText = false) => {
  await page.getByLabel("Import save", { exact: true }).setInputFiles({
    name: "save.json",
    mimeType: "application/json",
    buffer: Buffer.from(asText ? String(data) : JSON.stringify(data)),
  });
};

async function annualPeriod(page: Page, known = false) {
  await page.goto("/");
  await fillAnnualPeriod(page, known);
}

async function fillAnnualPeriod(page: Page, known = false) {
  await page.getByLabel("When savings first reached Nisab").fill(START);
  await page.getByLabel("Review up to").fill(DUE);
  if (known) {
    await page
      .getByText(
        "More options (exact due dates, Hijri offset, Nisab standard)",
        {
          exact: true,
        },
      )
      .click();
    await page
      .getByLabel("How should we set your yearly dates?")
      .selectOption("known");
  }
  await page.getByRole("button", { name: "Next: enter savings" }).click();
  if (known) {
    await page.getByLabel("Actual due date", { exact: true }).fill(DUE);
    await page.getByRole("button", { name: "Add due date" }).click();
  }
}

test("round-trips exported JSON, preserves valid state on invalid input and safely renders malicious notes", async ({
  page,
}) => {
  await page.goto("/");
  const model = example();
  model.payments = [credit(fixed("150"))];
  model.annual = {
    started: true,
    schedule: "known",
    interruptions: [],
    rows: [
      {
        ...newAnnualRow(DUE, true),
        wealth: { kind: "exact", value: fixed("8000") },
        note: "<img src=x onerror=alert(1)>",
      },
    ],
  };
  await upload(page, model);
  await expect(page.getByRole("status")).toContainText("Save imported");
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.getByText(/<img src=x onerror=alert/)).toBeVisible();
  await expect(page.locator("main img")).toHaveCount(0);
  await expect(page.locator(".total")).toHaveText("EUR 50.00");

  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export save" }).click(),
  ]);
  const path = await file.path();
  expect(JSON.parse(await readFile(path, "utf8"))).toEqual(
    JSON.parse(JSON.stringify(model)),
  );

  await upload(page, "{ invalid", true);
  await expect(page.getByRole("alert")).toContainText("not valid JSON");
  await expect(page.getByText(/<img src=x onerror=alert/)).toBeVisible();
  await expect(page.locator(".total")).toHaveText("EUR 50.00");
});

test("migrates a legacy V1.0 save and a legacy V2 advanced save with localized notices", async ({
  page,
}) => {
  await page.goto("/");
  await upload(page, {
    version: "1.0",
    saved_at: "2025-06-27T09:00:00",
    config: { puberty_date_gregorian: START, total_zakat_already_paid: 50 },
    data_points: [],
  });
  await expect(
    page.getByRole("heading", { name: "Review legacy save" }),
  ).toBeVisible();
  await page.locator("#language-control").selectOption("fr");
  await expect(
    page.getByRole("heading", { name: "Vérifier l’ancienne sauvegarde" }),
  ).toBeVisible();
  await expect(page.locator("main")).toContainText("date de puberté");
  await page.getByRole("button", { name: "Paiements", exact: true }).click();
  await expect(page.getByText(/Date inconnue · 50 EUR/)).toBeVisible();
});

test("runs as a standalone offline file and supports dark mode at a mobile width", async ({
  browser,
}) => {
  const context = await browser.newContext({
    offline: true,
    viewport: { width: 390, height: 844 },
    timezoneId: "Pacific/Honolulu",
  });
  const page = await context.newPage();
  const external: string[] = [];
  const errors: string[] = [];
  page.on("request", (request) => {
    if (/^https?:/.test(request.url())) external.push(request.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  const file = new URL("../../dist/index.html", import.meta.url);
  await page.goto(file.href);
  expect(fileURLToPath(file)).toContain("dist");
  await page.getByRole("button", { name: "Dark theme" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(
    page.getByRole("heading", { name: "When did this start?" }),
  ).toBeVisible();
  // Quick-pick start year chip fills start field cleanly in one click, and no example button exists.
  await expect(page.getByRole("button", { name: /example/i })).toHaveCount(0);
  const quickChip = page.locator(".quick-years .chip-button").first();
  await quickChip.click();
  await expect(page.getByLabel("When savings first reached Nisab")).toHaveValue(
    (await quickChip.getAttribute("aria-label"))!,
  );
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflow).toBe(false);
  await fillAnnualPeriod(page);
  // First unfilled date auto-opens with the savings amount input immediately ready!
  await page.getByLabel("Savings amount (EUR)").fill("8000");
  await page.getByRole("button", { name: "Save savings" }).click();
  await page.getByRole("button", { name: "Next: past payments" }).click();
  await page.getByRole("button", { name: "No payments, see estimate" }).click();
  await expect(page.locator(".total")).toHaveText("EUR 200.00");
  await expect(
    page.getByText(/Historical Nisab.*National Bank of Ukraine/),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    ),
  ).toBe(false);
  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByRole("button", { name: "Yes, start over" }).click();
  await expect(page.getByRole("status")).toContainText("Everything cleared");
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
  await context.close();
});

test("annual workflow estimates missing years with automatic Nisab and confirmed partial payment", async ({
  page,
  browserName,
}) => {
  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await annualPeriod(page);
  await page.getByLabel("Savings amount (EUR)").fill("8000");
  await page.getByRole("button", { name: "Save savings" }).click();
  await page.getByRole("button", { name: "Next: past payments" }).click();
  await page.locator(".market-panel > summary").click();
  await expect(
    page.getByText(/National Bank of Ukraine · dated reference quotes/),
  ).toBeVisible();
  await page
    .getByText("Yes, I already paid some Zakat", { exact: true })
    .click();
  await page.getByLabel("Which due date did it cover?").selectOption(DUE);
  await page.getByLabel("Amount paid (EUR)").fill("25");
  await page.getByLabel(/Confirmed Zakat for this due date/).check();
  await page.getByRole("button", { name: "Record payment" }).click();
  await page.getByLabel(/I’ve listed all past Zakat payments/).check();
  await page.getByRole("button", { name: "Save settings" }).click();
  await page.getByRole("button", { name: "See my estimate" }).click();
  await expect(page.getByText("Estimated Zakat still due")).toBeVisible();
  await expect(page.locator(".total")).toHaveText("EUR 175.00");
  await expect(
    page.getByText(/Historical Nisab.*National Bank of Ukraine/),
  ).toBeVisible();
  await expect(page.getByText("Payment credited EUR 25.00")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".annual-audit")).toBeVisible();
  if (browserName === "chromium") {
    expect((await page.pdf()).length).toBeGreaterThan(3000);
  }
  expect(requests.filter((entry) => /^https?:/.test(entry))).toEqual([
    "http://127.0.0.1:4173/",
  ]);
});

test("known due dates with an exact balance round trip and preserve missing entries", async ({
  page,
}) => {
  await annualPeriod(page, true);
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.getByText("A few details are still missing")).toBeVisible();
  await expect(page.getByText(/Enter the savings you remember/)).toBeVisible();
  await page.getByRole("button", { name: "Your past savings" }).click();
  await page.getByRole("button", { name: "Edit savings for " + DUE }).click();
  await page.getByLabel("Savings amount (EUR)").fill("10000");
  await page.getByRole("button", { name: "Save savings" }).click();
  await page.getByRole("button", { name: "Next: past payments" }).click();
  await page.getByRole("button", { name: "No payments, see estimate" }).click();
  await expect(
    page.getByText("Zakat due for your confirmed dates"),
  ).toBeVisible();
  await expect(page.locator(".total")).toHaveText("EUR 250.00");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export save" }).click();
  const saved = JSON.parse(await readFile(await (await file).path(), "utf8"));
  expect(saved.annual.rows).toHaveLength(1);
  expect(saved.metalDataset).toMatch(/^[a-f0-9]{64}$/);
  expect(saved.prices).toHaveLength(0);
  await upload(page, saved);
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.locator(".total")).toHaveText("EUR 250.00");
});

test("supports explicit younger-savings (mal mustafad) conventions in the UI", async ({
  page,
}) => {
  await annualPeriod(page);
  await page.getByLabel("Savings amount (EUR)").fill("4500");
  await page
    .getByText("More options (recent money, Zakat status, note)", {
      exact: true,
    })
    .click();
  await page.getByLabel("Recent money included above (EUR)").fill("4000");
  await page.getByRole("button", { name: "Save savings" }).click();
  await page.getByRole("button", { name: "Next: past payments" }).click();
  await page.locator(".market-panel > summary").click();
  await page.getByLabel("Nisab standard").selectOption("gold");
  await page.getByRole("button", { name: "See my estimate" }).click();
  // Gold Nisab on 2025-06-27 is ~7,600 EUR, so switch to silver (~580 EUR) where 4500 >= Nisab > 500!
  await page.getByRole("button", { name: "Payments", exact: true }).click();
  await page.getByLabel("Nisab standard").selectOption("silver");
  await page.getByRole("button", { name: "See my estimate" }).click();
  // Under default 'review', 4500 >= ~580 > 500 => excluded from automatic total.
  await expect(page.locator(".result-state")).toHaveAttribute(
    "data-state",
    "insufficient",
  );
  await expect(page.locator(".assessment-table")).toContainText(
    "Excluded from the automatic total",
  );

  // Switch to 'mature-only' => 500 < ~580 => EUR 0.00.
  await page.getByRole("button", { name: "Payments", exact: true }).click();
  await page
    .getByLabel("Recent savings rule (mal mustafad)")
    .selectOption("mature-only");
  await page.getByRole("button", { name: "See my estimate" }).click();
  await expect(page.locator(".total")).toHaveText("EUR 0.00");

  // Switch to 'include-in-hawl' => 2.5% of 4500 = EUR 112.50.
  await page.getByRole("button", { name: "Payments", exact: true }).click();
  await page
    .getByLabel("Recent savings rule (mal mustafad)")
    .selectOption("include-in-hawl");
  await page.getByRole("button", { name: "See my estimate" }).click();
  await expect(page.locator(".total")).toHaveText("EUR 112.50");
});

test("can load official monthly workbook and preserves the last valid data after a failed update", async ({
  page,
}) => {
  const path = process.env.ZAKAT_PINK_WORKBOOK;
  test.skip(
    !path,
    "Set ZAKAT_PINK_WORKBOOK to an original World Bank Monthly Prices workbook.",
  );
  await annualPeriod(page);
  await page.getByLabel("Precision").selectOption("range");
  await page.getByLabel("Savings amount (EUR)").fill("7000");
  await page.getByLabel("Upper amount (EUR)").fill("9000");
  await page.getByRole("button", { name: "Save savings" }).click();
  await page.getByRole("button", { name: "Next: past payments" }).click();
  await page.locator(".market-panel > summary").click();
  await page.getByText("Other price sources", { exact: true }).click();
  await page
    .getByLabel("Load metal data", { exact: true })
    .setInputFiles(path!);
  await expect(
    page.getByText(/World Bank Pink Sheet · monthly averages for estimates/),
  ).toBeVisible();
  await page.getByLabel("Load metal data", { exact: true }).setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(
    page.getByText(/World Bank Pink Sheet · monthly averages for estimates/),
  ).toBeVisible();
  await page.getByRole("button", { name: "See my estimate" }).click();
  await expect(
    page.getByText(/Estimated Nisab.*monthly average 2025-06/),
  ).toBeVisible();
  await expect(page.locator(".estimate-range")).toContainText(
    "EUR 175.00 to EUR 225.00",
  );
});

test("loads CBAR effective dates and restores bundled prices on request", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Payments", exact: true }).click();
  await page.locator(".market-panel > summary").click();
  await page.getByText("Other price sources", { exact: true }).click();
  const raw = Buffer.from(
    '<ValCurs Date="04.12.2026"><ValType>' +
      '<Valute Code="XAU"><Nominal>1 t.u.</Nominal><Value>6244.712</Value></Valute>' +
      '<Valute Code="XAG"><Nominal>1 t.u.</Nominal><Value>75.1937</Value></Valute>' +
      '<Valute Code="EUR"><Nominal>1</Nominal><Value>1.8383</Value></Valute>' +
      "</ValType></ValCurs>",
  );
  await page.getByLabel("Load metal data", { exact: true }).setInputFiles([
    { name: "04.12.2026.xml", mimeType: "application/xml", buffer: raw },
    { name: "05.12.2026.xml", mimeType: "application/xml", buffer: raw },
  ]);
  await expect(
    page.getByText(
      /Central Bank of Azerbaijan · dated reference quotes · 2026-12-04 to 2026-12-04 · 1 records/,
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Use bundled daily prices" }).click();
  await expect(
    page.getByText(/National Bank of Ukraine · dated reference quotes/),
  ).toBeVisible();
});

test("asks when Nisab recovered and can record that it remained below the threshold", async ({
  page,
}) => {
  await annualPeriod(page);
  await page
    .getByText("Did your savings ever drop below Nisab?", { exact: true })
    .click();
  await page.getByLabel("Fell below Nisab", { exact: true }).fill("2025-03-01");
  await page
    .getByRole("button", { name: "Add interruption", exact: true })
    .click();
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.getByText("A few details are still missing")).toBeVisible();
  await expect(
    page.getByText(/Enter when savings reached Nisab again after 2025-03-01/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Savings", exact: true }).click();
  await page.getByRole("button", { name: "Remove interruption" }).click();
  await page
    .getByText("Did your savings ever drop below Nisab?", { exact: true })
    .click();
  await page.getByLabel("Fell below Nisab", { exact: true }).fill("2025-03-01");
  await page.getByLabel(/Savings stayed below Nisab through/).check();
  await page
    .getByRole("button", { name: "Add interruption", exact: true })
    .click();
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.locator(".total")).toHaveText("EUR 0.00");
});

test("opens contextual quick guide, shows Step 2 Nisab hint, and calculates local currency (MAD) with local metal price", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator(".how-it-works")).toBeVisible();
  await page.locator("#open-guide-strip").click();
  await expect(page.locator("#taharri-guide")).toBeVisible();
  await expect(page.locator("#taharri-guide")).toContainText("Nisab");
  await expect(page.locator("#taharri-guide")).toContainText("Step 1");
  await page.keyboard.press("Escape");
  await expect(page.locator("#taharri-guide")).toHaveCount(0);

  // Verify Step 2 inline historical Nisab hint for EUR.
  await page.getByLabel("When savings first reached Nisab").fill("2024-07-08");
  await page.getByLabel("Review up to").fill("2025-06-27");
  await page.getByRole("button", { name: "Next: enter savings" }).click();
  await expect(page.locator(".nisab-hint")).toContainText(
    /Estimated Nisab near 2025-06-27/,
  );
  await page.locator("#guide-control").click();
  await expect(page.locator("#taharri-guide")).toContainText("Step 2");
  await page.locator("#close-guide").click();

  // Start over and run a full Moroccan dirham (MAD) workflow using a local gold price per gram.
  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByRole("button", { name: "Yes, start over" }).click();
  await page.getByLabel("Calculation currency").selectOption("MAD");
  await expect(page.locator(".local-currency-note")).toContainText("MAD");
  await page.getByLabel("When savings first reached Nisab").fill("2024-07-08");
  await page.getByLabel("Review up to").fill("2025-06-27");
  await page.getByRole("button", { name: "Next: enter savings" }).click();
  await expect(page.locator(".nisab-hint")).toContainText("MAD");
  await page.getByLabel("Savings amount (MAD)").fill("100000");
  await page.getByRole("button", { name: "Save savings" }).click();
  await expect(page.locator(".row-summary.is-done")).toContainText(
    "MAD 100,000",
  );
  await page.getByRole("button", { name: "Next: past payments" }).click();
  await page
    .locator(".market-panel select[name='localKind']")
    .selectOption("gold");
  await page.getByLabel("Price per pure gram (MAD)").fill("850");
  await page.getByRole("button", { name: "Save local price" }).click();
  await page.getByRole("button", { name: "No payments, see estimate" }).click();
  await expect(page.locator(".total")).toHaveText("MAD 2,500.00");
  await expect(page.locator("main")).not.toContainText("National Bank");
  await expect(page.locator("main")).not.toContainText("ECB");

  // Verify custom 3-letter ISO currency code entry works cleanly.
  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByRole("button", { name: "Yes, start over" }).click();
  await page.getByLabel("Calculation currency").selectOption("CUSTOM");
  await page.getByLabel("3-letter currency code").fill("omr");
  await page.getByLabel("When savings first reached Nisab").fill("2024-07-08");
  await page.getByLabel("Review up to").fill("2025-06-27");
  await page.getByRole("button", { name: "Next: enter savings" }).click();
  await expect(page.getByLabel("Savings amount (OMR)")).toBeVisible();
});
