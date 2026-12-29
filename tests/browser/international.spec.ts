import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { DUE, START, credit, example, fixed } from "../domain/fixtures";

const language = (page: Page) => page.locator("#language-control");

test("moves keyboard focus through visible header controls and keeps wide figures inside their table", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to calculator" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Import save", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Export save", exact: true }),
  ).toBeFocused();
  const fixture = example();
  fixture.annual = {
    started: true,
    schedule: "known",
    interruptions: [],
    rows: [
      {
        date: DUE,
        note: "",
        eligibility: "established",
        wealth: { kind: "exact", value: fixed("999999999999999.99999999") },
      },
    ],
  };
  await page.getByLabel("Import save", { exact: true }).setInputFiles({
    name: "high-precision.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.locator(".assessment-scroll")).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(375);
  const dimensions = await page
    .locator(".assessment-scroll")
    .evaluate((scroller) => [scroller.clientWidth, scroller.scrollWidth]);
  expect(dimensions[1]).toBeGreaterThan(dimensions[0]);
  await expect(page.locator(".assessment-scroll")).toHaveAttribute(
    "tabindex",
    "0",
  );
  fixture.annual.rows[0].wealth!.value = fixed("4000000");
  await page.getByLabel("Import save", { exact: true }).setInputFiles({
    name: "six-figure.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  const amount = page.locator(".assessment-amount");
  await expect(amount).toHaveText("EUR 100,000.00");
  expect(
    await amount.evaluate((cell) => {
      const line = document.createRange();
      line.selectNodeContents(cell);
      return line.getClientRects().length;
    }),
  ).toBe(1);
});

test("inspects populated layouts across viewports, languages and themes", async ({
  page,
}, testInfo) => {
  test.setTimeout(60_000);
  const second = "2026-06-17";
  const fixture = example(START, second);
  fixture.annual = {
    schedule: "known",
    started: true,
    rows: [DUE, second].map((date, index) => ({
      date,
      note: "",
      eligibility: "established",
      wealth: { kind: "exact", value: fixed(index ? "10000" : "8000") },
    })),
    interruptions: [],
  };
  fixture.payments = [credit(fixed("35"))];
  await page.goto("/");
  await page.getByLabel("Import save", { exact: true }).setInputFiles({
    name: "review.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(fixture)),
  });
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.locator(".total")).toHaveText("EUR 415.00");
  for (const locale of ["en", "fr", "ar"]) {
    await language(page).selectOption(locale);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.locator(".total")).toBeVisible();
    await page.evaluate(async () => await document.fonts.ready);
    for (const theme of ["light", "dark"]) {
      if ((await page.locator("html").getAttribute("data-theme")) !== theme)
        await page.locator("#theme-control").click();
      for (const width of [375, 430, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 980 });
        await expect
          .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
          .toBe(width);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: testInfo.outputPath(`estimate-${locale}-${theme}-${width}.png`),
        });
      }
    }
  }
});

async function savedModel(page: Page, name: string) {
  const ready = page.waitForEvent("download");
  await page.getByRole("button", { name, exact: true }).click();
  const file = await ready;
  return JSON.parse(await readFile(await file.path(), "utf8"));
}

test("switches languages through a GBP workflow, preserves unsaved input and saves, and prints in Arabic", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Calculation currency").selectOption("GBP");
  await page.getByLabel("When savings first reached Nisab").fill(START);
  await page.getByLabel("Review up to").fill(DUE);
  await page
    .getByText("More options (exact due dates, Hijri offset, Nisab standard)", {
      exact: true,
    })
    .click();
  await page
    .getByLabel("How should we set your yearly dates?")
    .selectOption("known");
  await language(page).selectOption("fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByLabel("Devise du calcul")).toHaveValue("GBP");
  await expect(page.getByLabel("Début (date ou année)")).toHaveValue(START);
  await page
    .getByRole("button", { name: "Suivant : saisir l’épargne" })
    .click();
  await page.getByLabel("Échéance réelle", { exact: true }).fill(DUE);
  await page.getByRole("button", { name: "Ajouter l’échéance" }).click();
  await page.getByLabel("Montant épargné (GBP)").fill("8\u202f000,50");
  await language(page).selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByLabel(/قيمة المدخرات/)).toHaveValue("٨٠٠٠٫٥٠");
  await page.getByLabel(/قيمة المدخرات/).fill("٨٬٠٠٠٫٥٠");
  await page.getByRole("button", { name: "حفظ المدخرات" }).click();
  await page.getByRole("button", { name: "التقدير", exact: true }).click();
  await expect(page.locator(".total")).toContainText("٢٠٠٫٠١");
  await expect(page.locator(".total")).toContainText("GBP");
  await expect(page.locator(".annual-audit table")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(
    page.getByRole("heading", { name: "الزكاة المقدّرة المتبقية" }),
  ).toBeVisible();
  await expect(page.locator(".annual-audit table")).toBeVisible();
  await page.emulateMedia({ media: "screen" });
  const ar = await savedModel(page, "تصدير نسخة الحفظ");
  await language(page).selectOption("en");
  await expect(page.locator(".total")).toHaveText("GBP 200.01");
  const en = await savedModel(page, "Export save");
  expect(ar).toEqual(en);
  expect(en.annual).toMatchObject({
    currency: "GBP",
    rows: [{ wealth: { value: { min: "8000.50", max: "8000.50" } } }],
  });
  await page.getByRole("button", { name: "Period", exact: true }).click();
  await expect(page.getByLabel("Calculation currency")).toBeDisabled();
  // Session draft survives reload in the same tab, and inline Start over clears it cleanly back to EUR.
  await language(page).selectOption("ar");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("[name=currency]")).toHaveValue("GBP");
  await page.getByRole("button", { name: "البدء من جديد" }).click();
  await page.getByRole("button", { name: "نعم، امسح الكل" }).click();
  await expect(page.locator("[name=currency]")).toHaveValue("EUR");
});

test("uses Arabic-Indic date input and localized validation", async ({
  page,
}) => {
  await page.goto("/");
  await language(page).selectOption("ar");
  await page.getByLabel("بداية بلوغ النصاب (تاريخ أو سنة)").fill("٢٠٢٤-١٣");
  await page.getByRole("button", { name: "التالي: إدخال المدخرات" }).click();
  await expect(page.getByRole("alert")).toContainText("أدخل");
  await page.getByLabel("بداية بلوغ النصاب (تاريخ أو سنة)").fill("٢٠٢٤-٠٧");
  await page.getByLabel("حتى تاريخ").fill("2026-06-17");
  await page.getByRole("button", { name: "التالي: إدخال المدخرات" }).click();
  await expect(
    page.getByRole("heading", { name: "مدخراتك في كل سنة" }),
  ).toBeVisible();
  await expect(page.getByText("٩ المحرّم ١٤٤٧ هـ")).toBeVisible();
});

test("runs the actual standalone build with embedded identity, local fonts and paused motion offline", async ({
  browser,
}, testInfo) => {
  const context = await browser.newContext({
    offline: true,
    locale: "fr-FR",
    viewport: { width: 375, height: 812 },
  });
  const page = await context.newPage();
  const requests: string[] = [];
  const consoleErrors: string[] = [];
  page.on("request", (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  try {
    await page.goto(new URL("../../dist/index.html", import.meta.url).href);
    await expect(page.locator("html")).toHaveAttribute("lang", "fr");
    await expect(page.locator("img.identity")).toHaveAttribute(
      "src",
      /^data:image\/svg\+xml/,
    );
    await expect(page.locator("link[rel=icon]")).toHaveAttribute(
      "href",
      /^data:image\/svg\+xml/,
    );
    const atmosphere = page.locator(".atmosphere");
    await expect(page.locator(".petals i")).toHaveCount(10);
    await expect
      .poll(() =>
        atmosphere.evaluate(
          (node) => getComputedStyle(node, "::before").animationDuration,
        ),
      )
      .toBe("28s");
    await page.locator("#motion-control").click();
    await expect
      .poll(() =>
        atmosphere.evaluate(
          (node) => getComputedStyle(node, "::before").animationPlayState,
        ),
      )
      .toBe("paused");
    await page.reload();
    await expect(page.locator("#motion-control")).toHaveAccessibleName(
      "Reprendre l’animation",
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator("#motion-control")).toBeDisabled();
    await expect
      .poll(() =>
        atmosphere.evaluate(
          (node) => getComputedStyle(node, "::before").animationName,
        ),
      )
      .toBe("none");
    await language(page).selectOption("ar");
    const loaded = await page.evaluate(async () => {
      const sans = await document.fonts.load('400 16px "DM Sans"', "Taharri");
      const serif = await document.fonts.load(
        '500 28px "Playfair Display"',
        "Taharri",
      );
      const arabic = await document.fonts.load(
        '400 16px "IBM Plex Sans Arabic"',
        "الزكاة",
      );
      return [sans.length, serif.length, arabic.length];
    });
    expect(loaded).toEqual([1, 1, 1]);
    expect(requests).toEqual([]);
    expect(consoleErrors).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath("offline-mobile-rtl.png"),
    });
  } finally {
    await context.close();
  }
});

test("shows in-app and printed scholarly notice, omits example button, and prevents EUR/English leaks in FR/AR GBP sessions", async ({
  page,
}) => {
  test.slow();
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  await expect(page.locator(".scholarly-notice")).toBeVisible();
  await expect(page.locator(".scholarly-notice")).toContainText(
    "Not reviewed by a scholar yet",
  );
  await expect(page.getByRole("button", { name: /example/i })).toHaveCount(0);
  await page.screenshot({
    path: "test-results/capri-sun-home-1440-light.png",
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBe(390);
  await page.screenshot({
    path: "test-results/capri-sun-home-390-light.png",
  });
  await page.setViewportSize({ width: 1440, height: 960 });

  // Build a multi-year scenario with an approximate expense event to verify language switching
  // directly on Estimate without worker races, localized provider names, and zero raw enum tokens.
  await page.getByLabel("When savings first reached Nisab").fill("2023-06");
  await page.getByLabel("Review up to").fill("2026-06-17");
  await page.getByRole("button", { name: "Next: enter savings" }).click();
  // Step 2 auto-opens the first unfilled year, Escape closes it cleanly, and reopening advances across dates.
  await expect(page.locator(".progress-pill")).toContainText("0 of");
  await page.keyboard.press("Escape");
  await expect(page.locator(".annual-row .editor")).toHaveCount(0);
  await page
    .getByRole("button", { name: /Edit savings for/ })
    .first()
    .click();
  await page.getByLabel("Savings amount (EUR)").fill("8500");
  await page.getByRole("button", { name: "Save savings" }).click();
  await expect(page.locator(".progress-pill")).toContainText("1 of");
  await page.getByLabel("Savings amount (EUR)").fill("11000");
  await page.getByRole("button", { name: "Save savings" }).click();
  await page
    .getByText("Can’t remember a balance? Estimate from income & events", {
      exact: true,
    })
    .click();
  await page
    .getByText("Monthly savings, income & big changes", { exact: true })
    .click();
  const evForm = page.getByRole("form", { name: "Financial event" });
  await evForm.getByLabel("Event type").selectOption("expense");
  await evForm.getByLabel("Event date or start").fill("2025-02");
  await evForm.getByLabel("Amount (EUR)").fill("1800");
  await evForm.getByRole("button", { name: "Add financial event" }).click();
  await page.getByRole("button", { name: "Next: past payments" }).click();
  await page.getByRole("button", { name: "No payments, see estimate" }).click();
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator(".scenario-table")).toBeVisible();
  await expect(page.locator(".sensitivity-list")).toBeVisible();

  await language(page).selectOption("fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    "Impossible de terminer la comparaison",
  );
  await expect(page.locator("main")).toContainText(
    "Banque nationale d’Ukraine",
  );
  await expect(page.locator("main")).toContainText("Dépense importante");
  await expect(page.locator("main")).not.toContainText("(expense)");

  await language(page).selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    "تعذّر إكمال مقارنة السيناريوهات",
  );
  await expect(page.locator("main")).toContainText("البنك الوطني الأوكراني");
  await expect(page.locator("main")).toContainText("مصروف كبير");
  await expect(page.locator("main")).not.toContainText("(expense)");

  // Verify RTL active step pill stays strictly inside the 390px viewport even after resize.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(async () => {
      const box = await page.locator(".step.active").boundingBox();
      return Boolean(box && box.x >= 0 && box.x + box.width <= 390);
    })
    .toBe(true);

  await language(page).selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator("main")).toContainText("Major expense near");

  // Verify LTR active step pill stays fully inside the 390px viewport and toggle aria-pressed works.
  await expect
    .poll(async () => {
      const box = await page.locator(".step.active").boundingBox();
      return Boolean(box && box.x >= 0 && box.x + box.width <= 390);
    })
    .toBe(true);
  await expect(page.locator("#motion-control")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.locator("#motion-control").click();
  await expect(page.locator("#motion-control")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator("#motion-control").click();
  await page.setViewportSize({ width: 1440, height: 960 });

  // Verify direct missing-date jump from Step 4 partial breakdown back to Step 2 with editor open.
  await page.getByRole("button", { name: /Enter balance for/ }).click();
  await expect(page.locator(".annual-row .editor")).toBeVisible();
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await page.locator("#theme-control").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.locator("#theme-control").click();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".scholarly-notice")).toBeVisible();
  await page.emulateMedia({ media: "screen" });

  // Verify native date inputs in FR/AR, GBP FX freshness label, 1-click No Zakat due, and zero leaks.
  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByRole("button", { name: "Yes, start over" }).click();
  await language(page).selectOption("fr");
  await expect(page.locator('input[name="to"]')).toHaveAttribute(
    "type",
    "date",
  );
  await expect(page.locator(".scholarly-notice")).toContainText(
    "Pas encore vérifié par un savant",
  );
  await page.getByLabel("Devise du calcul").selectOption("GBP");
  await page.getByLabel("Début (date ou année)").fill("2024-07-08");
  await page.getByLabel("Jusqu’au").fill("2025-06-27");
  await page
    .getByRole("button", { name: "Suivant : saisir l’épargne" })
    .click();
  await page
    .getByText("Un solde manque ? L’estimer à partir de vos revenus", {
      exact: true,
    })
    .click();
  await page
    .getByText("Soldes que vous connaissez à d’autres dates", { exact: true })
    .click();
  const memory = page.getByRole("form", { name: "Solde de mémoire" });
  await memory.getByLabel("Quand vous déteniez ce solde").fill("2024-07-08");
  await memory.getByLabel("Montant (GBP)").fill("8000");
  await memory.getByRole("button", { name: "Ajouter le solde" }).click();
  await expect(page.locator("main")).not.toContainText("EUR 8000");
  await expect(page.locator("main")).toContainText("GBP");
  await page.getByRole("button", { name: /Modifier l’épargne/ }).click();
  await page.getByRole("button", { name: "Pas de zakat cette année" }).click();
  await page
    .getByRole("button", { name: "Suivant : paiements déjà versés" })
    .click();
  await page.locator(".market-panel > summary").click();
  await expect(page.locator("main")).toContainText("BCE GBP/EUR");
  await expect(page.locator("main")).not.toContainText("Monetary wealth");
  await expect(page.locator("main")).not.toContainText("records.");
  await expect(page.locator("main")).not.toContainText("entered.");
  await page.getByRole("button", { name: "Voir mon estimation" }).click();
  await expect(page.locator(".assessment-table")).toContainText(
    "Aucune zakat due (indiqué par vous)",
  );
  await expect(page.locator("main")).not.toContainText("No Zakat due (marked");
  await language(page).selectOption("ar");
  await expect(page.locator(".scholarly-notice")).toContainText(
    "لم يراجعه عالم بعد",
  );
  await expect(page.locator(".assessment-table")).toContainText(
    "لا زكاة مستحقّة (بحسب إدخالك)",
  );
  await expect(page.locator("main")).not.toContainText(
    "No obligation reported",
  );
  await page.getByRole("button", { name: "الفترة", exact: true }).click();
  await expect(page.locator('input[name="to"]')).toHaveAttribute(
    "type",
    "date",
  );
});
import { Buffer } from "node:buffer";
