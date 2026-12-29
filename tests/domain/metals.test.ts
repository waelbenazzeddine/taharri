import { describe, expect, it } from "vitest";
import { civil, ordinal } from "../../src/calendar";
import { bundled, bundledMetals } from "../../src/dataset";
import { market } from "../../src/market";
import { makeMetals, normalizeDecimal, readPink } from "../../src/metal-files";
import { ticks } from "../../src/quantity";
import { DUE, example, fixed } from "./fixtures";

describe("market snapshots", () => {
  it("indexes and hashes more than 30 years of daily two-metal data", async () => {
    const observations = Array.from({ length: 11_000 }, (_, i) => [
      civil(ordinal("1995-01-01") + i),
      "53.2",
      "0.61",
    ]);
    const data = {
      source: "Test",
      frequency: "daily",
      unit: "eur-gram",
      observations,
    };
    const snapshot = await makeMetals(data);
    const reversed = await makeMetals({
      ...data,
      observations: observations.slice().reverse(),
    });
    expect(snapshot.version).toBe(reversed.version);
    const model = example();
    model.prices = [];
    const price = market(model, bundled, snapshot);
    expect(price.quote("silver", observations[10_985][0]).band.lo).toBe(
      ticks("0.61"),
    );
    expect(price.quote("silver", "2030-01-01").missing).toBe(true);
    expect(price.nisab(observations[10_985][0], true).continuous).toBe(false);
  });

  it("distinguishes monthly USD per ounce calculations from daily evidence", async () => {
    const snapshot = await makeMetals({
      source: "Monthly test",
      unit: "usd-ounce",
      frequency: "monthly",
      observations: [["2025-06", "3110.34768", "31.1034768"]],
    });
    const model = example();
    model.prices = [
      {
        ...model.prices[0],
        kind: "usd",
        from: DUE,
        to: DUE,
        basis: "dated",
        value: fixed("1.25"),
      },
    ];
    const quotes = market(model, bundled, snapshot);
    expect(quotes.quote("gold", DUE).missing).toBe(true);
    expect(quotes.nisab(DUE, false, true)).toMatchObject({
      band: { lo: ticks("6800"), hi: ticks("6800") },
      approximate: true,
    });
    expect(quotes.nisab("2025-07-01", false, true).missing).toBe(true);
  });

  it.each([
    [["2025-02-29", "60", "1"]],
    [[DUE, "0", "1"]],
    [
      [DUE, "60", "1"],
      [DUE, "50", "1"],
    ],
    [[DUE, "60", "1", "59"]],
  ])(
    "rejects malformed or contradictory market observations %j",
    async (...observations) => {
      await expect(
        makeMetals({
          source: "Test",
          frequency: "daily",
          unit: "eur-gram",
          observations,
        }),
      ).rejects.toThrow();
    },
  );

  it("uses the effective NBU day, respects archive gaps and allows a dated manual override", () => {
    const model = example();
    model.prices = [];
    const original = market(model, bundled, bundledMetals);
    expect(original.quote("gold", "2000-09-10").missing).toBe(true);
    const afterLast = civil(ordinal(bundledMetals.metadata.last) + 1);
    expect(original.quote("gold", afterLast).missing).toBe(true);
    // The source publishes 2084.16 UAH/oz and 49.0608 UAH/EUR on this effective day.
    expect(original.quote("silver", "2026-12-06").band).toEqual({
      lo: ticks("1.36580120"),
      hi: ticks("1.36580121"),
    });
    model.prices = [
      {
        id: "own-source",
        kind: "silver",
        from: DUE,
        to: DUE,
        value: fixed("2"),
        source: "Manual",
        basis: "dated",
      },
    ];
    expect(
      market(model, bundled, bundledMetals).quote("silver", DUE).band.lo,
    ).toBe(ticks("2"));
  });

  it("normalizes decimal and scientific price strings without float drift and rejects truncated zip entries", async () => {
    expect(normalizeDecimal("1234.56")).toBe("1234.56000000");
    expect(normalizeDecimal("2.5e3")).toBe("2500.00000000");
    expect(normalizeDecimal("1.234567895e0")).toBe("1.23456790");
    expect(normalizeDecimal("1e999")).toBeUndefined();
    expect(normalizeDecimal("NaN")).toBeUndefined();

    // Craft a ZIP with a valid EOCD and central directory pointing past EOF.
    const zip = new Uint8Array(120);
    const view = new DataView(zip.buffer);
    // Local file header at offset 0
    view.setUint32(0, 0x04034b50, true);
    // Central directory at offset 30
    const cd = 30;
    const name = new TextEncoder().encode("xl/workbook.xml");
    view.setUint32(cd, 0x02014b50, true);
    view.setUint16(cd + 10, 0, true);
    view.setUint32(cd + 20, 5000, true); // compressed size beyond EOF
    view.setUint32(cd + 24, 5000, true);
    view.setUint16(cd + 28, name.length, true);
    view.setUint32(cd + 42, 0, true);
    zip.set(name, cd + 46);
    const eocd = cd + 46 + name.length;
    view.setUint32(eocd, 0x06054b50, true);
    view.setUint16(eocd + 10, 1, true);
    view.setUint32(eocd + 16, cd, true);
    await expect(readPink(zip.buffer.slice(0, eocd + 22))).rejects.toThrow(
      /Unsupported entry inside the spreadsheet/,
    );
  });
});
