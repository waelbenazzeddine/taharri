import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { estimateAnnual, newAnnualRow } from "../../src/annual";
import { market } from "../../src/market";
import { point, SCALE, ticks, UNKNOWN } from "../../src/quantity";
import { saveSchema } from "../../src/schema";
import { FILE_LIMIT, readSave } from "../../src/storage";
import { bundled, credit, DUE, example, fixed, START } from "./fixtures";

describe("bundled financial data", () => {
  it("uses ECB daily observations with no generated weekend records or pre-EUR extrapolation", () => {
    const model = example();
    const prices = market(model, bundled, undefined, false);
    expect(bundled.metadata.first).toBe("1999-01-04");
    expect(prices.quote("usd", "1999-01-04").band).toEqual(
      point(ticks("1.1789")),
    );
    for (const date of ["1998-12-31", "2025-01-05", "2050-06-07"]) {
      expect(prices.quote("usd", date).band).toEqual(UNKNOWN);
    }
    expect(prices.quote("gold", "1990-01-01").band).toEqual(UNKNOWN);
  });

  it("preserves the source date on weekend and ECB-designated closures within a bounded age", () => {
    const model = example();
    const prices = market(model, bundled, undefined, true);
    expect(prices.quote("usd", "2025-01-05").provenance.join(" ")).toContain(
      "2025-01-03",
    );
    expect(prices.quote("usd", "2000-12-25").provenance.join(" ")).toContain(
      "2000-12-22",
    );
    const gap = {
      ...bundled,
      observations: [["2024-12-20", "1.1"]],
      closures: ["2024-12-23", "2024-12-24", "2024-12-25"],
    };
    expect(
      market(model, gap, undefined, true).quote("usd", "2024-12-25").missing,
    ).toBe(true);
    expect(
      market(model, gap, undefined, true).quote("usd", "2024-12-26").missing,
    ).toBe(true);
  });

  it("ignores monthly averages for daily valuation and never applies a manual quote to another date", () => {
    const model = example();
    const sample = model.prices[0];
    model.prices = [
      { ...sample, basis: "monthly-average" },
      {
        ...sample,
        id: "dated",
        basis: "dated",
        from: DUE,
        to: DUE,
        value: fixed("65"),
      },
    ];
    const prices = market(model, bundled);
    expect(prices.quote("gold", DUE).band).toEqual(point(ticks("65")));
    expect(prices.quote("gold", DUE).provenance.join(" ")).toContain(
      "manual quote",
    );
    expect(prices.quote("gold", START).band).toEqual(UNKNOWN);
  });

  it("does not allow overlapping historical quote ranges to contradict each other", () => {
    const model = example();
    model.annual = {
      started: true,
      schedule: "estimate",
      rows: [
        {
          ...newAnnualRow(DUE, false),
          wealth: { kind: "exact", value: fixed("8000") },
        },
      ],
      interruptions: [],
    };
    model.prices.push({
      ...model.prices[0],
      id: "bad",
      from: DUE,
      to: DUE,
      basis: "dated",
      value: fixed("60"),
    });
    expect(estimateAnnual(model, bundled).status).toBe("insufficient");
  });

  it("outward-rounds reciprocal exchange valuations", () => {
    const model = example();
    const prices = market(model, { ...bundled, observations: [[DUE, "3"]] });
    expect(prices.dollarsToEur(point(SCALE), DUE).band).toEqual({
      lo: 33_333_333n,
      hi: 33_333_334n,
    });
  });
});

describe("reproducible, validated local saves", () => {
  it("round-trips annual assessments, prices, payment allocations, calendar settings and results", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 5000, max: 30_000 }),
        fc.integer({ min: 0, max: 200 }),
        (wealth, paid) => {
          const model = example();
          model.annual = {
            started: true,
            schedule: "known",
            rows: [
              {
                ...newAnnualRow(DUE, true),
                wealth: { kind: "exact", value: fixed(String(wealth)) },
              },
            ],
            interruptions: [],
          };
          model.payments.push(credit(fixed(String(paid))));
          model.policy.offsets = [0, -1, 1];
          const saved = readSave(JSON.stringify(model));
          expect(saved).toEqual(model);
          expect(estimateAnnual(saved, bundled)).toEqual(
            estimateAnnual(model, bundled),
          );
        },
      ),
      { numRuns: 25 },
    );
  });

  it("rejects malformed, oversized, malicious and incompatible imported structures", () => {
    const base = example();
    expect(() => readSave("{<script>")).toThrow();
    expect(() => readSave(" ".repeat(FILE_LIMIT + 1))).toThrow(/4 MB/);
    expect(() => readSave(JSON.stringify({ ...base, version: 300 }))).toThrow();
    expect(() =>
      readSave(
        JSON.stringify({
          ...base,
          config: { script: "<img onerror=alert(1)>" },
        }),
      ),
    ).toThrow();
    expect(() =>
      readSave(
        JSON.stringify({
          ...base,
          payments: [{ ...credit(fixed("5")), id: "';alert(1)//" }],
        }),
      ),
    ).toThrow();
    expect(() =>
      readSave(
        JSON.stringify({
          ...base,
          annual: {
            ...base.annual,
            rows: [newAnnualRow("2025-02-31", true)],
          },
        }),
      ),
    ).toThrow();
    expect(() =>
      readSave(JSON.stringify({ ...base, payments: [credit(fixed("-1"))] })),
    ).toThrow();
    const saved = JSON.stringify(base).replace(
      /"version":2/,
      '"version":2,"__proto__":{"polluted":true}',
    );
    expect(() => readSave(saved)).toThrow();
    expect(Object.prototype).not.toHaveProperty("polluted");
  });

  it("migrates legacy V1.0 saves into annual memories and unallocated payments", () => {
    const legacy = {
      version: "1.0",
      saved_at: "2025-07-01T10:00:00Z",
      config: {
        puberty_date_gregorian: START,
        total_zakat_already_paid: 20,
        manual_gold_price: 70,
      },
      data_points: [
        {
          id: "dp_001",
          date_gregorian: DUE,
          assets_min: {
            liquidity: 0,
            gold_grams: 10,
            investments: 0,
            other: 0,
          },
          assets_max: {
            liquidity: 8000,
            gold_grams: 20,
            investments: 0,
            other: 0,
          },
          debts_max: 200,
          debts_min: 0,
        },
      ],
      intervals: [{ mode: "max" }],
    };
    const migrated = readSave(JSON.stringify(legacy));
    expect(migrated.period).toEqual({ from: START, to: "2025-07-01" });
    expect(migrated.prices).toEqual([]);
    expect(migrated.annual.assistance?.memories[0]).toMatchObject({
      kind: "range",
      value: { min: "0", max: "8000" },
    });
    expect(migrated.payments[0].kind).toBe("unallocated");
    expect(migrated.payments[0].due).toBeUndefined();
    expect(migrated.migrationNotes).toContain(
      "storage.migration_review_period",
    );
  });

  it("normalizes legacy V2 saves containing retired advanced-mode fields", () => {
    const legacyV2 = {
      ...example(),
      policy: {
        ...example().policy,
        basis: "conservative",
        fx: "exact",
        independent: false,
      },
      pools: [
        { id: "main", name: "Monetary wealth", unit: "EUR", opening: "fresh" },
      ],
      observations: [{ id: "o1", poolId: "main", date: DUE }],
      constraints: [],
      flows: [],
      continuity: [],
      events: [],
      payments: [{ ...credit(fixed("25")), poolId: "main" }],
      annual: {
        started: true,
        schedule: "known",
        reviewPeriod: { from: START, to: DUE },
        rows: [
          {
            ...newAnnualRow(DUE, true),
            wealth: { kind: "exact", value: fixed("8000") },
          },
        ],
        interruptions: [],
      },
    };
    const imported = readSave(JSON.stringify(legacyV2));
    expect(imported.annual.rows).toHaveLength(1);
    expect(imported.payments).toHaveLength(1);
    expect("poolId" in imported.payments[0]).toBe(false);
    expect(imported.migrationNotes).toContain(
      "storage.migration_omitted_advanced",
    );
  });

  it("refuses a calculation using a different market snapshot", () => {
    const model = example();
    model.dataset = "ecb-usd-" + "0".repeat(64);
    model.annual = {
      started: true,
      schedule: "known",
      rows: [
        {
          ...newAnnualRow(DUE, true),
          wealth: { kind: "exact", value: fixed("8000") },
        },
      ],
      interruptions: [],
    };
    expect(saveSchema.safeParse(model).success).toBe(true);
    expect(estimateAnnual(model, bundled).status).toBe("insufficient");
  });
});
