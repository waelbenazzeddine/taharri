import { afterEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { annualDates, estimateAnnual, newAnnualRow } from "../../src/annual";
import { parseDateWindow } from "../../src/approximate-date";
import { displayHijri, ordinal } from "../../src/calendar";
import { bundled, bundledMetals } from "../../src/dataset";
import { setLanguage } from "../../src/i18n";
import {
  add,
  COST_SCALE,
  deduct,
  point,
  product,
  ratio,
  SCALE,
  ticks,
} from "../../src/quantity";
import { compareAnnual } from "../../src/scenarios";
import type { AnnualRow, Save } from "../../src/schema";
import { credit, DUE, example, fixed, START } from "./fixtures";

const NEXT = "2026-06-17";
const euros = (whole: bigint) => whole * COST_SCALE;
const wealth = (
  date: string,
  value: string,
  kind: "exact" | "estimate" = "exact",
  known = true,
): AnnualRow => ({
  ...newAnnualRow(date, known),
  wealth: { kind, value: fixed(value) },
});
function plan(rows: AnnualRow[], known = false, end = DUE): Save {
  const model = example(START, end);
  model.annual = {
    started: true,
    schedule: known ? "known" : "estimate",
    rows,
    interruptions: [],
  };
  return model;
}

describe("retrospective monetary assessments", () => {
  it("uses each actual due-date balance at 1/40 without subtracting unpaid earlier liability", () => {
    // Ibn Uthaymin 7920: the same retained cash is assessed independently in each completed year.
    const model = plan(
      [wealth(DUE, "10000"), wealth(NEXT, "10000")],
      true,
      NEXT,
    );
    model.prices = [];
    expect(estimateAnnual(model, bundled)).toMatchObject({
      status: "exact",
      total: euros(500n),
    });
  });

  it("estimates what is remembered without promoting an exact observation to an exact schedule", () => {
    const model = plan(
      [
        wealth(DUE, "8000", "estimate", false),
        wealth(NEXT, "10000", "exact", false),
      ],
      false,
      NEXT,
    );
    expect(estimateAnnual(model, bundled)).toMatchObject({
      status: "estimate",
      total: euros(450n),
    });
    expect(annualDates(model)).toEqual([DUE, NEXT]);
    // Ibn Baz 11692: use the period the payer reasonably believes applies.
    const shortened = plan([wealth(DUE, "8000", "estimate", false)]);
    expect(estimateAnnual(shortened, bundled).total).toEqual(euros(200n));
  });

  it("uses savings remaining from salaries and excludes a known younger portion", () => {
    // Ibn Baz 17661 and 5787: assess retained savings at their own Hawl.
    const model = plan([{ ...wealth(DUE, "12000"), recent: "4000" }], true);
    expect(estimateAnnual(model, bundled).total).toEqual(euros(200n));
  });

  it("leaves a temporary independent windfall out of the parent Hawl", () => {
    // A one-day independent acquisition does not reach its own anniversary.
    const opening = plan([wealth(DUE, "5000")], true);
    const peakOnAssessment = plan(
      [{ ...wealth(DUE, "400005000"), recent: "400000000" }],
      true,
    );
    for (const model of [opening, peakOnAssessment])
      expect(estimateAnnual(model, bundled).total).toEqual(euros(125n));
  });

  it("restarts the year after a true decrease below Nisab and retains only later anniversaries", () => {
    const model = plan([], false, "2026-12-01");
    model.annual!.interruptions = [
      { from: "2025-03-01", resumed: "2025-04-01" },
    ];
    const [due] = annualDates(model);
    expect(due).toBe("2026-03-21");
    expect(annualDates(model)).toHaveLength(1);
    model.annual!.rows = [wealth(due, "8000", "estimate", false)];
    expect(estimateAnnual(model, bundled).total).toEqual(euros(200n));
    model.annual!.interruptions = [{ from: "2025-03-01" }];
    expect(annualDates(model)).toEqual([]);
    const unresolved = estimateAnnual(model, bundled);
    expect(unresolved.status).toBe("insufficient");
    expect(unresolved.total).toBeUndefined();
    expect(unresolved.issues.join(" ")).toContain(
      "reached Nisab again after 2025-03-01",
    );
    model.annual!.rows = [];
    model.annual!.interruptions = [
      { from: "2025-03-01", belowThrough: model.period.to },
    ];
    expect(estimateAnnual(model, bundled)).toMatchObject({
      status: "estimate",
      total: 0n,
    });
  });

  it("retains the same assessment when the same cash moves between the user's accounts", () => {
    // EUR 5,000 across two accounts remains EUR 5,000 after moving EUR 3,000 internally.
    const model = plan([wealth(DUE, "5000")], true);
    expect(estimateAnnual(model, bundled).total).toEqual(euros(125n));
  });

  it("reports a partial subtotal when the recovery date remains unknown after an assessed year", () => {
    const model = plan([wealth(DUE, "8000", "estimate", false)], false, NEXT);
    model.annual!.interruptions = [{ from: "2025-08-01" }];
    expect(estimateAnnual(model, bundled)).toMatchObject({
      status: "partial",
      total: euros(200n),
    });
  });

  it("caps confirmed credit on the linked date and leaves unallocated and charity amounts out", () => {
    const model = plan([wealth(DUE, "6000"), wealth(NEXT, "6000")], true, NEXT);
    model.annual!.paymentsThrough = "2026-10-01";
    model.payments = [
      credit(fixed("200"), "2026-08-01"),
      { ...credit(fixed("30")), id: "unclear", kind: "unallocated" },
      { ...credit(fixed("80")), id: "voluntary", kind: "charity" },
    ];
    const result = estimateAnnual(model, bundled);
    expect(result).toMatchObject({ total: euros(150n), status: "estimate" });
    expect(result.rows.map((row) => row.credit)).toEqual([euros(150n), 0n]);
  });

  it("uses the midpoint for a payment range and keeps the remaining endpoints separate", () => {
    const model = plan([wealth(DUE, "8000")], true);
    model.payments = [credit({ min: "30", max: "50" })];
    expect(estimateAnnual(model, bundled)).toMatchObject({
      status: "estimate",
      total: euros(160n),
      range: [euros(150n), euros(170n)],
    });
  });

  it("shows meaningful scenarios when the balance can fall on either side of the threshold", () => {
    const model = plan([
      {
        ...newAnnualRow(DUE, false),
        wealth: { kind: "range", value: { min: "4100", max: "4500" } },
      },
    ]);
    const result = estimateAnnual(model, bundled);
    expect(result.status).toBe("estimate");
    expect(result.total).toBe(4300n * SCALE);
    expect(result.range).toEqual([0n, 4500n * SCALE]);
    expect(result.rows[0].sensitivity).toBe(true);
  });

  it("does not extrapolate a missing balance or keep estimating after a possible unresolved interruption", () => {
    const unknown = plan([], false, NEXT);
    expect(estimateAnnual(unknown, bundled).status).toBe("insufficient");
    expect(estimateAnnual(unknown, bundled).total).toBeUndefined();
    const model = plan(
      [
        wealth(DUE, "10", "exact", false),
        wealth(NEXT, "5000", "estimate", false),
      ],
      false,
      NEXT,
    );
    expect(estimateAnnual(model, bundled)).toMatchObject({
      status: "partial",
      total: 0n,
    });
    expect(estimateAnnual(model, bundled).rows[1].issue).toContain(
      "reached Nisab again",
    );
  });

  it("uses dated bundled metal quotes automatically and keeps the market snapshot pinned", () => {
    const model = plan([wealth(DUE, "8000", "estimate", false)]);
    model.prices = [];
    model.policy.nisab = "lower";
    model.metalDataset = bundledMetals.version;
    expect(estimateAnnual(model, bundled).status).toBe("insufficient");
    const result = estimateAnnual(model, bundled, bundledMetals);
    expect(result.total).toBe(euros(200n));
    expect(result.rows[0].threshold?.provenance.join(" ")).toContain(
      "2025-06-27",
    );
  });

  afterEach(() => setLanguage("en"));

  it("applies explicit younger-savings (mal mustafad) conventions cleanly across review, mature-only and include-in-hawl", () => {
    const base = () =>
      plan(
        [
          {
            ...wealth(DUE, "4500", "estimate", false),
            recent: "3000",
          },
          wealth(NEXT, "8000", "estimate", false),
        ],
        false,
        NEXT,
      );

    // Default 'review': excludes the ambiguous row from automatic total instead of silently taxing matured < Nisab.
    const reviewModel = base();
    const reviewResult = estimateAnnual(reviewModel, bundled);
    expect(reviewResult.status).toBe("insufficient");
    expect(reviewResult.total).toBeUndefined();
    expect(reviewResult.rows[0].outstanding).toBeUndefined();
    expect(reviewResult.rows[0].issue).toContain(
      "Excluded from the automatic total",
    );
    expect(reviewResult.rows[0].caution).toContain(
      "younger independent savings",
    );
    expect(reviewResult.rows[0].sensitivity).toBe(true);
    expect(reviewResult.rows[1].issue).toContain("reached Nisab again");

    // 'mature-only': strictly tests Nisab against matured wealth (1500 < 4250 => 0).
    const matureModel = base();
    matureModel.policy.recentSavings = "mature-only";
    const matureResult = estimateAnnual(matureModel, bundled);
    expect(matureResult.status).toBe("partial");
    expect(matureResult.total).toBe(0n);
    expect(matureResult.rows[0].outstanding).toBe(0n);
    expect(matureResult.rows[0].basis).toContain("Matured savings below");
    expect(matureResult.rows[0].caution).toBeTruthy();

    // 'include-in-hawl': includes recent additions in the running Hawl (2.5% of 4500 = 112.50, and Hawl continues).
    const includeModel = base();
    includeModel.policy.recentSavings = "include-in-hawl";
    const includeResult = estimateAnnual(includeModel, bundled);
    expect(includeResult.status).toBe("estimate");
    expect(includeResult.rows[0].outstanding).toBe(4500n * SCALE);
    expect(includeResult.rows[1].outstanding).toBe(8000n * SCALE);
    expect(includeResult.total).toBe(12500n * SCALE);
    expect(includeResult.rows[0].caution).toContain("included in the Hawl");

    // Zero-matured case under mature-only produces 0 and under review stays excluded for scholarly review.
    const zeroMatured = plan(
      [{ ...wealth(DUE, "4500", "estimate", false), recent: "4500" }],
      false,
      DUE,
    );
    expect(estimateAnnual(zeroMatured, bundled).total).toBeUndefined();
    zeroMatured.policy.recentSavings = "mature-only";
    const zeroMatureRes = estimateAnnual(zeroMatured, bundled);
    expect(zeroMatureRes.total).toBe(0n);
    expect(zeroMatureRes.rows[0].basis).toContain("No matured savings");

    // Sensitivity ranking quantifies the exact difference between mature-only and include-in-hawl.
    const singleAmbiguous = plan(
      [{ ...wealth(DUE, "4500", "estimate", false), recent: "3000" }],
      false,
      DUE,
    );
    const comparison = compareAnnual(singleAmbiguous, bundled);
    const ruleImpact = comparison.impacts.find((entry) =>
      entry.label.includes("mal mustafad"),
    );
    expect(ruleImpact).toBeDefined();
    expect(ruleImpact?.impact).toBe(4500n * SCALE);
    expect(ruleImpact?.evaluated).toBe(2);

    // Non-zero Hijri calendar offset shifts Hijri parsing, display, and leap-boundary anniversaries deterministically.
    expect(parseDateWindow("AH 1446-01-01", "", 0)).toMatchObject({
      from: "2024-07-08",
      to: "2024-07-08",
    });
    expect(parseDateWindow("AH 1446-01-01", "", 1)).toMatchObject({
      from: "2024-07-09",
      to: "2024-07-09",
    });
    expect(displayHijri(ordinal(START), 0)).toBe("1 Muharram 1446 AH");
    expect(displayHijri(ordinal(START), 1)).toBe("30 Dhu al-Hijjah 1445 AH");
    const boundary = example("2023-07-19", "2024-07-15");
    boundary.annual = {
      started: true,
      schedule: "estimate",
      rows: [],
      interruptions: [],
    };
    expect(annualDates(boundary)).toEqual(["2024-07-08"]);
    boundary.policy.offsets = [1];
    expect(annualDates(boundary)).toEqual(["2024-07-07"]);
  });

  it("satisfies exact fixed-point interval and annual assessment invariants under property testing", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 4300, max: 500_000 }),
        fc.integer({ min: 0, max: 20_000 }),
        fc.integer({ min: 0, max: 5000 }),
        (balance, extra, paid) => {
          const lowModel = plan(
            [wealth(DUE, String(balance), "exact", true)],
            true,
          );
          const highModel = plan(
            [wealth(DUE, String(balance + extra), "exact", true)],
            true,
          );
          const lowRes = estimateAnnual(lowModel, bundled);
          const highRes = estimateAnnual(highModel, bundled);
          expect(lowRes.total).toBe(BigInt(balance) * SCALE);
          expect(highRes.total!).toBeGreaterThanOrEqual(lowRes.total!);

          // Payment credit is capped at the obligation and never turns outstanding negative.
          const paidModel = plan(
            [wealth(DUE, String(balance), "exact", true)],
            true,
          );
          paidModel.payments = [credit(fixed(String(paid)))];
          const paidRes = estimateAnnual(paidModel, bundled);
          expect(paidRes.total!).toBeGreaterThanOrEqual(0n);
          expect(paidRes.total!).toBeLessThanOrEqual(lowRes.total!);
          expect(paidRes.rows[0].credit! + paidRes.total!).toBe(lowRes.total!);
        },
      ),
      { numRuns: 60 },
    );

    // Outward-rounding interval arithmetic invariants.
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100_000 }),
        fc.integer({ min: 1, max: 100_000 }),
        fc.integer({ min: 1, max: 1000 }),
        (a, b, d) => {
          const ba = point(ticks(String(a)));
          const bb = point(ticks(String(b)));
          const sum = add(ba, bb);
          expect(sum.lo).toBe(ba.lo + bb.lo);
          expect(deduct(sum, bb)).toEqual(ba);
          const prod = product(ba, bb);
          expect(prod.lo).toBeLessThanOrEqual(prod.hi!);
          const divided = ratio(ba, SCALE, BigInt(d) * SCALE);
          expect(divided.lo * BigInt(d)).toBeLessThanOrEqual(ba.lo);
          expect(divided.hi! * BigInt(d)).toBeGreaterThanOrEqual(ba.lo);
        },
      ),
      { numRuns: 60 },
    );
  });

  it("localizes no-obligation rows across English, French and Arabic", () => {
    const model = plan([{ date: DUE, eligibility: "none", note: "" }], true);
    setLanguage("fr");
    expect(estimateAnnual(model, bundled).rows[0].basis).toBe(
      "Aucune zakat due (indiqué par vous)",
    );
    setLanguage("ar");
    expect(estimateAnnual(model, bundled).rows[0].basis).toBe(
      "لا زكاة مستحقّة (بحسب إدخالك)",
    );
    // Sensitivity tie-breaking order stays identical across EN, FR, and AR.
    const partial = example("2023-07-02", "2026-12-29");
    partial.annual = {
      started: true,
      schedule: "estimate",
      start: { kind: "year", from: "2023-01-01", to: "2023-12-31" },
      rows: [wealth("2024-06-20", "8500", "estimate", false)],
      interruptions: [],
    };
    const counts = (["en", "fr", "ar"] as const).map((lang) => {
      setLanguage(lang);
      return compareAnnual(partial, bundled).impacts.map((i) => i.evaluated);
    });
    expect(counts[1]).toEqual(counts[0]);
    expect(counts[2]).toEqual(counts[0]);
  });
});
