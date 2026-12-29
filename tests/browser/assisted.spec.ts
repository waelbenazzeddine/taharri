import { Buffer } from "node:buffer";
import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { DUE, START } from "../domain/fixtures";
import { createHash } from "node:crypto";

test("reconstructs remembered balances, reviews proposals and compares uncertain payments", async ({
  page,
  browserName,
}) => {
  test.setTimeout(60_000);
  const consoleErrors: string[] = [];
  const requests: string[] = [];
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("request", (request) => {
    if (/^https?:/.test(request.url())) requests.push(request.url());
  });
  async function snap(name: string) {
    expect(consoleErrors).toEqual([]);
    const before = consoleErrors.length;
    await page.screenshot({
      path: test.info().outputPath(name),
      fullPage: true,
    });
    if (browserName === "webkit") {
      // WebKit enforces page style-src CSP on Playwright's own screenshot stylesheet injection.
      const added = consoleErrors.splice(before);
      expect(added.every((msg) => msg.includes("style-src"))).toBe(true);
    }
  }
  await page.goto("/");
  const first = page.getByLabel("When savings first reached Nisab");
  await first.fill("2024-07");
  await first.press("Tab");
  await expect(page.getByLabel("Review up to")).toBeFocused();
  await page.getByLabel("Review up to").fill("2026-06-17");
  await page
    .getByText("More options (exact due dates, Hijri offset, Nisab standard)", {
      exact: true,
    })
    .click();
  await page.getByLabel("Exact start date override (optional)").fill(START);
  await page.getByRole("button", { name: "Next: enter savings" }).click();
  await expect(
    page.getByText(/Using 2024-07-08 as the main start date/),
  ).toBeVisible();
  await page
    .getByText("Can’t remember a balance? Estimate from income & events", {
      exact: true,
    })
    .click();
  const settings = page.getByRole("form", { name: "Estimation method" });
  await settings
    .getByLabel("How to fill in missing years")
    .selectOption("events");
  await settings.getByRole("button", { name: "Apply method" }).click();
  await page.getByText("Balances from other dates", { exact: true }).click();
  const memory = page.getByRole("form", { name: "Remembered balance" });
  await memory.getByLabel("When you held this balance").fill(START);
  await memory.getByLabel("How exact is this?").selectOption("exact");
  await memory.getByLabel("Amount (EUR)").fill("8000");
  await memory.getByRole("button", { name: "Add remembered balance" }).click();
  await memory.getByLabel("When you held this balance").fill("2026-06-17");
  await memory.getByLabel("How exact is this?").selectOption("exact");
  await memory.getByLabel("Amount (EUR)").fill("10000");
  await memory.getByRole("button", { name: "Add remembered balance" }).click();
  await page
    .getByText("Monthly savings, income & big changes", { exact: true })
    .click();
  const event = page.getByRole("form", { name: "Financial event" });
  await event.getByLabel("Event type").selectOption("transfer");
  await event.getByLabel("Event date or start").fill("2025-01");
  await event.getByLabel("Amount (EUR)").fill("6500");
  await event.getByRole("button", { name: "Add financial event" }).click();
  await expect(
    page.getByText(/Internal transfer · zero net change · 2025-01/),
  ).toBeVisible();
  await snap("assisted-savings-events.png");
  const proposal = page
    .locator(".reconstruction-panel .annual-row")
    .filter({ hasText: DUE });
  await proposal.getByRole("button", { name: "Skip this year" }).click();
  await expect(proposal.getByText(/rejected/)).toBeVisible();
  await proposal.getByRole("button", { name: "Undo skip" }).click();
  await proposal.getByRole("button", { name: "Accept" }).click();
  await expect(proposal.getByText(/accepted/)).toBeVisible();
  await proposal.getByText("Edit amount or range", { exact: true }).click();
  const edit = page.getByRole("form", { name: "Edit proposal for " + DUE });
  await edit.getByLabel("Amount (EUR)").fill("8800");
  await edit.getByLabel("Upper amount (optional)").fill("9200");
  await edit.getByRole("button", { name: "Save proposal amount" }).click();
  await expect(proposal.getByText(/edited reconstruction/)).toBeVisible();
  await settings
    .getByLabel("Include unreviewed suggestions in the estimate")
    .check();
  await settings.getByRole("button", { name: "Apply method" }).click();
  await page.getByRole("button", { name: "Next: past payments" }).click();
  await page
    .getByText("Yes, I already paid some Zakat", { exact: true })
    .click();
  const payment = page.getByRole("form", { name: "Add a past payment" });
  await payment.getByLabel("Date paid (if known)").fill("2026-06");
  await payment.getByLabel("Amount paid (EUR)").fill("80");
  await payment
    .getByText("More options (range, approximate amount, or charity)", {
      exact: true,
    })
    .click();
  await payment.getByLabel("Upper estimate (if using a range)").fill("100");
  await payment.getByRole("button", { name: "Record payment" }).click();
  await snap("assisted-payments-nisab.png");
  await page.getByRole("button", { name: "See my estimate" }).click();
  await expect(page.locator(".total")).toHaveText("EUR 475.00");
  const lowerScenario = page
    .locator(".scenario-table tbody tr")
    .filter({ hasText: "Lower estimate" })
    .locator("td");
  await expect(page.locator(".estimate-range")).toContainText(
    (await lowerScenario.textContent())!,
  );
  await expect(page.getByText(/31 start dates evaluated/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "What matters most to double-check" }),
  ).toBeVisible();
  await expect(
    page.getByText(/Possible historical payments · EUR 100.00 difference/),
  ).toBeVisible();
  await page.getByText("Test custom assumptions", { exact: true }).click();
  const custom = page.getByRole("form", {
    name: "Custom scenario assumptions",
  });
  await custom
    .getByLabel("Where unlinked payments apply")
    .selectOption("latest");
  await custom.getByRole("button", { name: "Compare custom scenario" }).click();
  const customLine = page
    .locator(".scenario-table tbody tr")
    .filter({ hasText: "Custom scenario" });
  await expect(
    customLine.getByText("EUR 385.00", { exact: true }),
  ).toBeVisible();
  await customLine
    .getByText("Custom scenario", { exact: true })
    .first()
    .click();
  await expect(
    customLine.getByText(/Possible deduction of EUR 90.00 for 2026-06-17/),
  ).toBeVisible();
  await snap("assisted-scenarios-sensitivity.png");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export save" }).click();
  const content = await readFile(await (await download).path(), "utf8");
  const saved = JSON.parse(content);
  expect(saved.annual.start.kind).toBe("month");
  expect(saved.annual.assistance.reviews[0]).toMatchObject({
    decision: "edited",
    value: { min: "8800", max: "9200" },
  });
  expect(saved.payments[0].when.kind).toBe("month");
  expect(saved.payments[0].confirmed).toBe(false);
  await page.getByLabel("Import save", { exact: true }).setInputFiles({
    name: "roundtrip.json",
    mimeType: "application/json",
    buffer: Buffer.from(content),
  });
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.locator(".total")).toHaveText("EUR 475.00");
  await expect(
    customLine.getByText("EUR 385.00", { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".annual-audit")).toBeVisible();
  if (browserName === "chromium") {
    expect((await page.pdf()).length).toBeGreaterThan(3000);
  }
  expect(requests).toEqual(["http://127.0.0.1:4173/"]);
  expect(consoleErrors).toEqual([]);
});

test("loads a version-pinned historical ECB snapshot from a local file", async ({
  page,
}) => {
  await page.goto("/");
  const snapshot = JSON.parse(
    await readFile(
      new URL("../../data/processed/ecb-usd.json", import.meta.url),
      "utf8",
    ),
  );
  snapshot.observations.pop();
  snapshot.metadata.count--;
  snapshot.metadata.last = snapshot.observations.at(-1)[0];
  snapshot.metadata.version =
    "ecb-usd-" +
    createHash("sha256")
      .update(JSON.stringify([snapshot.observations, snapshot.closures]))
      .digest("hex");
  const model = {
    version: 2,
    period: { from: START, to: DUE },
    dataset: snapshot.metadata.version,
    policy: {
      nisab: "lower",
      debt: "no-unpaid-deduction",
      hawl: "continuous",
      basis: "conservative",
      calendar: "tabular-civil",
      offsets: [0],
      fx: "exact",
      independent: false,
      paymentsComplete: true,
    },
    pools: [{ id: "main", name: "EUR", unit: "EUR", opening: "fresh" }],
    observations: [],
    constraints: [],
    flows: [],
    prices: [],
    continuity: [],
    events: [],
    payments: [],
    migrationNotes: [],
    annual: {
      schedule: "known",
      started: true,
      rows: [
        {
          date: DUE,
          wealth: { kind: "exact", value: { min: "8000", max: "8000" } },
          eligibility: "established",
          note: "",
        },
      ],
      interruptions: [],
    },
  };
  await page.getByLabel("Import save", { exact: true }).setInputFiles({
    name: "old.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(model)),
  });
  await expect(
    page.getByRole("heading", {
      name: "Original exchange-rate snapshot unavailable",
    }),
  ).toBeVisible();
  await page
    .getByLabel("Load original ECB snapshot", { exact: true })
    .setInputFiles({
      name: "ecb-usd.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(snapshot)),
    });
  await expect(page.getByText("Original ECB snapshot restored.")).toBeVisible();
  await page.getByRole("button", { name: "Estimate", exact: true }).click();
  await expect(page.locator(".total")).toHaveText("EUR 200.00");
});
