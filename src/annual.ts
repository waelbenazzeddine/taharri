import { diagnostic } from "./i18n";
import { anniversary, civil, ordinal, toHijri } from "./calendar";
import {
  market,
  historicalRate,
  priceConflict,
  type FxDataset,
  type MetalDataset,
  type Quote,
} from "./market";
import { ledger, paymentAssessment } from "./payments";
import { band, product, ticks, UNKNOWN, ZERO } from "./quantity";
import { isBundledCurrency } from "./currency";
import type { AnnualRow, Payment, RecentSavingsPolicy, Save } from "./schema";

export function currencyLocked(model: Save) {
  const plan = model.annual;
  const help = plan.assistance;
  return Boolean(
    model.payments.length ||
    plan.rows.some((row) => row.wealth || row.recent) ||
    help?.memories.length ||
    help?.events.length ||
    help?.limits.length ||
    help?.reviews.some((review) => review.value),
  );
}

export function annualDates(model: Save): string[] {
  const plan = model.annual;
  if (!plan.started) return [];
  const { from, to } = model.period;
  if (plan.schedule === "known")
    return plan.rows
      .map((row) => row.date)
      .filter((date) => date >= from && date <= to)
      .sort();

  const dates: string[] = [];
  let start: string | undefined = from;
  const offset = model.policy.offsets[0];
  for (const window of [...plan.interruptions, undefined]) {
    if (window?.resumed && window.resumed <= from) continue;
    if (!start) break;
    const anchor = toHijri(ordinal(start), offset);
    for (let year = anchor.year + 1; ; year++) {
      const date = civil(anniversary(anchor, year, offset));
      if (date > to || (window && date >= window.from)) break;
      dates.push(date);
    }
    start = window?.resumed;
  }
  return dates;
}

export function newAnnualRow(date: string, known: boolean): AnnualRow {
  return { date, eligibility: known ? "established" : "estimate", note: "" };
}

export function omittedObligations(evidence: Save, dates: readonly string[]) {
  const plan = evidence.annual;
  if (plan.schedule === "known") return [];
  const firstPossible = plan.start?.from ?? evidence.period.from;
  const schedule = new Set(dates);
  const established = new Set(
    plan.rows
      .filter((row) => row.eligibility === "established")
      .map((row) => row.date),
  );
  const cutoff = plan.paymentsThrough ?? evidence.period.to;
  const linkedDates = new Set(
    evidence.payments.flatMap((entry) => (entry.due ? [entry.due] : [])),
  );
  for (const payment of evidence.payments)
    if (isLinkedCredit(payment, linkedDates, cutoff))
      established.add(payment.due!);
  return [...established]
    .filter(
      (date) =>
        date >= firstPossible &&
        date <= evidence.period.to &&
        !schedule.has(date),
    )
    .sort();
}

export const scheduleConflict = (date: string) =>
  diagnostic("annual.review_the_schedule_it_does_not_include", date);

export type AssessedRow = {
  date: string;
  basis: string;
  threshold?: Quote;
  outstanding?: bigint;
  assessed?: bigint;
  range?: [bigint, bigint];
  credit?: bigint;
  issue?: string;
  caution?: string;
  missing?: "balance" | "valuation";
  sensitivity?: boolean;
};

export type AnnualResult = {
  status: "exact" | "estimate" | "partial" | "insufficient";
  total?: bigint;
  range?: [bigint, bigint];
  rows: AssessedRow[];
  issues: string[];
};

export function prepareAnnual(
  model: Save,
  data: FxDataset,
  metals?: MetalDataset,
  exchange?: FxDataset,
) {
  const currency = model.annual.currency ?? "EUR";
  const bundled = isBundledCurrency(currency);
  const mismatch =
    model.dataset !== data.metadata.version ||
    (model.metalDataset && model.metalDataset !== metals?.version) ||
    (model.annual.currencyDataset &&
      model.annual.currencyDataset !== exchange?.metadata.version);
  const prices = market(model, data, bundled ? metals : undefined, true);
  const thresholds = [new Map<string, Quote>(), new Map<string, Quote>()];
  return {
    issue: mismatch
      ? diagnostic("annual.load_the_market_data_saved_with_this")
      : priceConflict(model),
    prices,
    threshold(date: string, preferMonthly: boolean) {
      const cache = thresholds[preferMonthly ? 1 : 0];
      let quote = cache.get(date);
      if (!quote) {
        const base = prices.nisab(date, false, true, preferMonthly);
        if (currency === "EUR" || !bundled || base.missing) quote = base;
        else if (currency === "USD") {
          const conversion = prices.quote("usd", date);
          quote = {
            ...base,
            band: product(base.band, conversion.band),
            missing: conversion.missing,
            provenance: [...base.provenance, ...conversion.provenance],
          };
        } else {
          const rate = exchange && historicalRate(exchange, date, true);
          quote = rate
            ? {
                ...base,
                band: product(base.band, { lo: rate.rate, hi: rate.rate }),
                provenance: [
                  ...base.provenance,
                  diagnostic("market.ecb_pair_reference", currency, rate.date),
                ],
              }
            : {
                ...base,
                band: UNKNOWN,
                missing: true,
                provenance: [
                  ...base.provenance,
                  diagnostic("annual.no_historical_rate_for", currency, date),
                ],
              };
        }
        cache.set(date, quote);
      }
      return quote;
    },
  };
}

export function isLinkedCredit(
  entry: Payment,
  dates: Set<string>,
  cutoff: string,
) {
  return Boolean(
    entry.confirmed &&
    entry.due &&
    dates.has(entry.due) &&
    (entry.kind === "zakat" || entry.kind === "advance") &&
    entry.from &&
    entry.to &&
    entry.to <= cutoff &&
    (entry.kind === "advance" ? entry.to < entry.due : entry.from >= entry.due),
  );
}

export function estimateAnnual(
  model: Save,
  data: FxDataset,
  metals?: MetalDataset,
  prepared = prepareAnnual(model, data, metals),
  priceSide: "low" | "central" | "high" = "central",
  preferMonthly = false,
): AnnualResult {
  const plan = model.annual;
  const currency = plan.currency ?? "EUR";
  const recentPolicy: RecentSavingsPolicy =
    model.policy.recentSavings ?? "review";
  const empty = (issue: string): AnnualResult => ({
    status: "insufficient",
    rows: [],
    issues: [issue],
  });
  if (!plan.started)
    return empty(diagnostic("annual.enter_the_period_you_want_to_review"));
  if (prepared.issue) return empty(prepared.issue);

  const known = plan.schedule === "known";
  const dates = annualDates(model);
  const omitted = omittedObligations(model, dates);
  if (omitted.length)
    return {
      status: "insufficient",
      rows: [],
      issues: omitted.map(scheduleConflict),
    };
  if (!dates.length && known)
    return empty(diagnostic("annual.add_the_dates_when_zakat_actually_fell"));
  const datesSet = new Set(dates);
  const entries = new Map(plan.rows.map((row) => [row.date, row]));
  const issues: string[] = [];
  const openInterruption = known
    ? undefined
    : plan.interruptions.find(
        (row) =>
          !row.resumed &&
          row.from <= model.period.to &&
          (!row.belowThrough || row.belowThrough < model.period.to),
      );
  if (openInterruption)
    issues.push(
      diagnostic(
        "annual.enter_when_savings_reached_nisab_again_after",
        openInterruption.from,
      ),
    );
  const stale = plan.rows.filter((row) => !datesSet.has(row.date));
  if (stale.length)
    issues.push(
      diagnostic("annual.review_saved_balances_outside_the_current_schedule"),
    );
  if (!known && !dates.length && !openInterruption)
    issues.push(diagnostic("annual.the_dates_you_entered_leave_no_completed"));

  const prices = prepared.prices;
  const paymentEnd = plan.paymentsThrough ?? model.period.to;
  const confirmed = model.payments.filter((entry) =>
    isLinkedCredit(entry, datesSet, paymentEnd),
  );
  const payments = ledger(
    {
      ...model,
      period: { ...model.period, to: paymentEnd },
      payments: confirmed,
    },
    prices,
    true,
    currency,
  );
  const eligiblePayments = new Set(confirmed);
  const needsPaymentReview =
    model.payments.some((entry) => {
      if (entry.kind === "charity" || eligiblePayments.has(entry)) return false;
      return !(
        entry.due &&
        (entry.due < model.period.from || entry.due > model.period.to)
      );
    }) || payments.issues.length > 0;
  if (needsPaymentReview)
    issues.push(
      diagnostic("annual.some_payments_need_review_the_calculation_credits"),
    );
  if (!model.policy.paymentsComplete)
    issues.push(
      diagnostic(
        "annual.review_past_zakat_payments_additional_eligible_payments",
      ),
    );

  let exact =
    known &&
    model.policy.paymentsComplete &&
    !needsPaymentReview &&
    !confirmed.some((entry) => entry.approximate);
  const rows: AssessedRow[] = [];
  let total = 0n;
  let lower = 0n;
  let upper = 0n;
  let needsRecovery = false;
  let previous = model.period.from;
  for (const date of dates) {
    const entry = entries.get(date) ?? newAnnualRow(date, known);
    const threshold = prepared.threshold(date, preferMonthly);
    if (
      plan.interruptions.some(
        ({ resumed }) => resumed && resumed > previous && resumed < date,
      )
    )
      needsRecovery = false;
    previous = date;
    if (entry.eligibility === "established") needsRecovery = false;
    const row: AssessedRow = { date, basis: "", threshold };
    rows.push(row);
    const credit = payments.linked.get(ordinal(date)) ?? ZERO;
    if (entry.eligibility === "none") {
      row.basis = diagnostic("annual.no_obligation_reported");
      row.outstanding = 0n;
      row.assessed = 0n;
      if (!known) needsRecovery = true;
      if (credit.hi !== 0n) {
        exact = false;
        issues.push(
          diagnostic("annual.review_the_payment_linked_to_where_no", date),
        );
      }
      continue;
    }
    if (
      entry.eligibility === "review" ||
      (entry.eligibility === "estimate" && needsRecovery)
    ) {
      row.issue = diagnostic("annual.confirm_recovery_or_due_date");
      needsRecovery = true;
      continue;
    }
    if (!entry.wealth) {
      row.missing = "balance";
      row.issue = diagnostic("annual.enter_remembered_savings");
      continue;
    }
    const savings = band(entry.wealth.value);
    const recent = entry.recent ? ticks(entry.recent) : 0n;
    const includeRecent = recentPolicy === "include-in-hawl";
    const fixedEligibility = entry.eligibility === "established";
    const lowerThreshold = threshold.band.lo;
    const upperThreshold = threshold.band.hi;
    if (fixedEligibility && !includeRecent && savings.hi === recent) {
      row.issue = diagnostic("annual.no_eligible_amount_remaining");
      continue;
    }
    if (
      !fixedEligibility &&
      upperThreshold !== null &&
      upperThreshold < lowerThreshold
    ) {
      row.issue = diagnostic("annual.price_records_disagree");
      continue;
    }
    if (
      !fixedEligibility &&
      (threshold.missing || upperThreshold === null) &&
      savings.hi !== 0n
    ) {
      row.missing = "valuation";
      row.issue = !isBundledCurrency(currency)
        ? diagnostic("annual.enter_local_metal_price", currency)
        : diagnostic("annual.load_historical_metal_prices");
      if (
        isBundledCurrency(currency) &&
        currency !== "EUR" &&
        threshold.provenance.length
      )
        row.issue = threshold.provenance.join(" · ");
      continue;
    }
    if (credit.hi === null) {
      row.issue = diagnostic("annual.linked_payment_needs_valuation");
      continue;
    }
    const midpoint = (savings.lo + savings.hi!) / 2n;
    const benchmark =
      priceSide === "low"
        ? lowerThreshold
        : priceSide === "high"
          ? (upperThreshold ?? lowerThreshold)
          : (lowerThreshold + (upperThreshold ?? lowerThreshold)) / 2n;
    const upperTarget = upperThreshold ?? lowerThreshold;
    const maturedMid = midpoint > recent ? midpoint - recent : 0n;
    const maturedLow = savings.lo > recent ? savings.lo - recent : 0n;
    const ambiguousMid =
      !fixedEligibility &&
      recent > 0n &&
      midpoint >= benchmark &&
      maturedMid < benchmark;
    const ambiguousLow =
      !fixedEligibility &&
      recent > 0n &&
      savings.lo >= upperTarget &&
      maturedLow < upperTarget;

    if (recentPolicy === "review" && ambiguousMid) {
      row.caution = diagnostic("annual.recent_savings_leave_below_nisab", date);
      row.issue = diagnostic("annual.recent_savings_need_policy_review", date);
      issues.push(row.caution);
      row.sensitivity = true;
      needsRecovery = true;
      continue;
    }

    const assess = (wealth: bigint, target: bigint) => {
      if (includeRecent)
        return fixedEligibility || (wealth > 0n && wealth >= target)
          ? wealth
          : 0n;
      const matured = wealth > recent ? wealth - recent : 0n;
      if (fixedEligibility) return matured;
      return matured > 0n && matured >= target ? matured : 0n;
    };

    const assessment = assess(midpoint, benchmark);
    row.assessed = assessment;
    const lowest = assess(savings.lo, upperTarget);
    const highest = assess(savings.hi!, lowerThreshold);
    const plausibleCredit = (credit.lo + credit.hi) / 2n;
    const line = (assessed: bigint, paid: bigint) =>
      paymentAssessment({ lo: assessed, hi: assessed }, { lo: paid, hi: paid });
    row.outstanding = line(assessment, plausibleCredit).outstanding.lo;
    row.range = [
      line(lowest, credit.hi).outstanding.lo,
      line(highest, credit.lo).outstanding.lo,
    ];
    row.credit = line(assessment, plausibleCredit).credited.lo;
    row.basis = fixedEligibility
      ? diagnostic("annual.completed_hawl_reported")
      : includeRecent
        ? midpoint > 0n && midpoint >= benchmark
          ? diagnostic("annual.estimated_eligibility")
          : diagnostic("annual.below_estimated_nisab")
        : midpoint > 0n && midpoint >= benchmark
          ? maturedMid === 0n
            ? diagnostic("annual.no_matured_wealth_above_nisab")
            : maturedMid < benchmark
              ? diagnostic("annual.matured_savings_below_nisab")
              : diagnostic("annual.estimated_eligibility")
          : diagnostic("annual.below_estimated_nisab");

    if (!fixedEligibility && (savings.lo === 0n || savings.lo < upperTarget))
      needsRecovery = true;
    if (ambiguousMid || ambiguousLow) {
      row.caution = includeRecent
        ? diagnostic("annual.recent_savings_included_under_policy", date)
        : diagnostic("annual.recent_savings_leave_below_nisab", date);
      issues.push(row.caution);
      row.sensitivity = true;
      if (!includeRecent) needsRecovery = true;
    }
    if (!fixedEligibility && benchmark > 0n) {
      const distance =
        midpoint >= benchmark ? midpoint - benchmark : benchmark - midpoint;
      row.sensitivity ||=
        distance * 10n <= benchmark ||
        (savings.lo < upperTarget && savings.hi! >= lowerThreshold);
    }
    if (credit.lo * 40n > assessment)
      issues.push(
        diagnostic("annual.the_payment_on_exceeds_the_assessment_excess", date),
      );
    total += row.outstanding;
    lower += row.range[0];
    upper += row.range[1];
    exact &&=
      fixedEligibility &&
      entry.wealth.kind === "exact" &&
      credit.lo === credit.hi;
  }
  const answered = rows.filter((row) => row.outstanding !== undefined).length;
  if ((dates.length || openInterruption) && !answered)
    return { status: "insufficient", rows, issues };
  const partial =
    answered < dates.length || stale.length > 0 || Boolean(openInterruption);
  return {
    status: partial ? "partial" : exact ? "exact" : "estimate",
    total,
    range: !partial && lower !== upper ? [lower, upper] : undefined,
    rows,
    issues,
  };
}
