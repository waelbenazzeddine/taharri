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
  await page.getByLabel("First date or year").fill(START);
  await page.getByLabel("Review through").fill(DUE);
  await page.getByLabel("Assessment dates").selectOption("known");
  await language(page).selectOption("fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByLabel("Devise du calcul")).toHaveValue("GBP");
  await expect(page.getByLabel("Date ou année de début")).toHaveValue(START);
  await page.getByRole("button", { name: "Passer à l’épargne" }).click();
  await page.getByLabel("Échéance réelle", { exact: true }).fill(DUE);
  await page.getByRole("button", { name: "Ajouter l’échéance" }).click();
  await page.getByLabel("Précision du montant").selectOption("exact");
  await page
    .getByLabel("Épargne ou montant minimal (GBP)")
    .fill("8\u202f000,50");
  await language(page).selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByLabel(/المدخرات أو الحدّ الأدنى/)).toHaveValue(
    "٨٠٠٠٫٥٠",
  );
  await page.getByLabel(/المدخرات أو الحدّ الأدنى/).fill("٨٬٠٠٠٫٥٠");
  await page.getByRole("button", { name: "حفظ المدخرات" }).click();
  await page.getByRole("button", { name: "التقدير", exact: true }).click();
  await expect(page.locator(".total")).toContainText("٢٠٠٫٠١");
  await expect(page.locator(".total")).toContainText("GBP");
  await expect(page.locator(".annual-audit table")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(
    page.getByRole("heading", { name: "تقدير الزكاة المتبقية" }),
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
  await language(page).selectOption("ar");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("[name=currency]")).toHaveValue("EUR");
});

test("uses Arabic-Indic date input and localized validation", async ({
  page,
}) => {
  await page.goto("/");
  await language(page).selectOption("ar");
  await page.getByLabel("تاريخ البداية أو سنتها").fill("٢٠٢٤-١٣");
  await page.getByRole("button", { name: "متابعة إلى المدخرات" }).click();
  await expect(page.getByRole("alert")).toContainText("أدخل");
  await page.getByLabel("تاريخ البداية أو سنتها").fill("٢٠٢٤-٠٧");
  await page.getByLabel("المراجعة حتى تاريخ").fill("2026-06-17");
  await page.getByRole("button", { name: "متابعة إلى المدخرات" }).click();
  await expect(
    page.getByRole("heading", { name: "المدخرات السابقة" }),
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

test("shows in-app and printed scholarly notice, loads example, and prevents EUR/English leaks in FR/AR GBP sessions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 960 });
  await page.goto("/");
  await expect(page.locator(".scholarly-notice")).toBeVisible();
  await expect(page.locator(".scholarly-notice")).toContainText(
    "Not validated for religious use",
  );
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
  await page.getByRole("button", { name: "Try an example" }).click();
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator(".scenario-table")).toBeVisible();
  await expect(page.locator(".sensitivity-list")).toBeVisible();
  // Verify language switching directly on Estimate never triggers a spurious comparison failure,
  // dynamically re-localizes example notes, and never leaks raw English tokens or provider names.
  await language(page).selectOption("fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(
    "La comparaison n’a pas abouti",
  );
  await expect(page.locator("main")).toContainText(
    "Relevé bancaire disponible",
  );
  await expect(page.locator("main")).toContainText(
    "Banque nationale d’Ukraine",
  );
  await expect(page.locator("main")).toContainText("Dépense importante");
  await expect(page.locator("main")).not.toContainText("(expense)");

  await language(page).selectOption("ar");
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator("main")).not.toContainText("لم تكتمل المقارنة");
  await expect(page.locator("main")).toContainText("كشف بنكي متوفّر");
  await expect(page.locator("main")).toContainText("البنك الوطني الأوكراني");
  await expect(page.locator("main")).toContainText("مصروف كبير");
  await expect(page.locator("main")).not.toContainText("(expense)");

  await language(page).selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator("main")).toContainText("Major expense near");

  // Verify active step pill '4 Estimate' stays fully inside the 390px viewport and toggle aria-pressed works.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.locator(".total")).toBeVisible();
  const pillBox = await page.locator(".step.active").boundingBox();
  expect(pillBox).not.toBeNull();
  expect(pillBox!.x).toBeGreaterThanOrEqual(0);
  expect(pillBox!.x + pillBox!.width).toBeLessThanOrEqual(390);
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
  // Verify aligned example schedule on Savings (2024-06-03 exact, no 8-decimal noise, no off-schedule callout).
  await page.getByRole("button", { name: "Savings", exact: true }).click();
  await expect(page.locator("main")).not.toContainText(
    "Balances outside this schedule",
  );
  await expect(page.locator("main")).not.toContainText(/\d\.\d{4,}/);

  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await page.locator("#theme-control").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.locator("#theme-control").click();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".scholarly-notice")).toBeVisible();
  await page.emulateMedia({ media: "screen" });

  // Verify native date inputs in FR/AR, GBP FX freshness label, and zero EUR/English leaks.
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Clear session" }).click();
  await language(page).selectOption("fr");
  await expect(page.locator('input[name="to"]')).toHaveAttribute(
    "type",
    "date",
  );
  await expect(page.locator(".scholarly-notice")).toContainText(
    "Non validé pour un usage religieux",
  );
  await page.getByLabel("Devise du calcul").selectOption("GBP");
  await page.getByLabel("Date ou année de début").fill("2024-07-08");
  await page.getByLabel("Examiner jusqu’au").fill("2025-06-27");
  await page.getByRole("button", { name: "Passer à l’épargne" }).click();
  await page
    .getByText("Reconstituer les soldes manquants", { exact: true })
    .click();
  await page
    .getByText("Soldes dont vous vous souvenez", { exact: true })
    .click();
  const memory = page.getByRole("form", { name: "Solde de mémoire" });
  await memory.getByLabel("Quand vous déteniez ce solde").fill("2024-07-08");
  await memory.getByLabel("Montant ou minimum (GBP)").fill("8000");
  await memory.getByRole("button", { name: "Ajouter le solde" }).click();
  await expect(page.locator("main")).not.toContainText("EUR 8000");
  await expect(page.locator("main")).toContainText("GBP");
  await page.getByRole("button", { name: /Modifier l’épargne/ }).click();
  await page.getByLabel("Éligibilité").selectOption("none");
  await page.getByRole("button", { name: "Enregistrer l’épargne" }).click();
  await page.getByRole("button", { name: "Passer aux paiements" }).click();
  await expect(page.locator("main")).toContainText("BCE GBP/EUR");
  await expect(page.locator("main")).not.toContainText("Monetary wealth");
  await expect(page.locator("main")).not.toContainText("records.");
  await expect(page.locator("main")).not.toContainText("entered.");
  await page.getByRole("button", { name: "Voir l’estimation" }).click();
  await expect(page.locator(".assessment-table")).toContainText(
    "Aucune obligation déclarée",
  );
  await expect(page.locator("main")).not.toContainText(
    "No obligation reported",
  );
  await language(page).selectOption("ar");
  await expect(page.locator(".scholarly-notice")).toContainText(
    "غير مُعتمد للاستخدام الشرعي",
  );
  await expect(page.locator(".assessment-table")).toContainText(
    "لا يوجد التزام مُبلّغ عنه",
  );
  await expect(page.locator("main")).not.toContainText(
    "No obligation reported",
  );
  await page.getByRole("button", { name: "الفترة", exact: true }).click();
  await expect(page.locator('input[name="to"]')).toHaveAttribute(
    "type",
    "date",
  );
  // Also verify loading example directly in Arabic produces Arabic notes.
  await page.getByRole("button", { name: "تجربة مثال" }).click();
  await expect(page.locator(".total")).toBeVisible();
  await expect(page.locator("main")).toContainText("كشف بنكي متوفّر");
});
import { Buffer } from "node:buffer";
