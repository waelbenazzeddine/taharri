import { estimateAnnual, prepareAnnual } from "./annual";
import { button, el, link } from "./dom";
import { displayNote, isolate, localDateLabel, money, t } from "./i18n";
import type { FxDataset, MetalDataset } from "./market";
import { COST_SCALE, displayAmount, exactPlaces, SCALE } from "./quantity";
import type { Comparison } from "./scenarios";
import { comparisonPanel } from "./scenarios-ui";
import { isBundledCurrency } from "./currency";
import type { Save } from "./schema";

const MISSED_YEARS =
  "https://binbaz.org.sa/fatwas/11692/كيفية-التوبة-لمن-امتنع-عن-إخراج-الزكاة-لعدة-سنوات";
const MISSED_AMOUNTS = "https://old.binothaimeen.net/content/7920";

export type ReportView = {
  model: Save;
  save: (model: Save, message: string, next?: number) => void;
  go: (step: number) => void;
  openDate: (date: string) => void;
  openMarket: () => void;
  metals?: MetalDataset;
  fx?: FxDataset;
  exchange?: FxDataset;
  comparison?: Comparison;
  comparing?: boolean;
  comparisonFailed?: boolean;
  retryComparison: () => void;
};

export function amountRange(min: string, max: string | null, currency: string) {
  if (max === null || min === max) return money(min, currency);
  return t("common.money_range_to", money(min, currency), money(max, currency));
}

export function annualResults(view: ReportView, section: HTMLElement) {
  if (view.comparisonFailed) {
    section.append(
      el("p", {}, t("annual-ui.the_comparison_did_not_finish")),
      button(t("annual-ui.retry_comparison"), view.retryComparison),
    );
    return;
  }
  if (view.comparing && !view.comparison) {
    section.append(
      el("p", { role: "status" }, t("annual-ui.evaluating_annual_scenarios")),
    );
    return;
  }
  const report =
    view.comparison?.central.report ??
    (view.fx
      ? estimateAnnual(
          view.model,
          view.fx,
          view.metals,
          prepareAnnual(view.model, view.fx, view.metals, view.exchange),
        )
      : { status: "insufficient" as const, rows: [], issues: [] });
  const lower = view.comparison?.lower?.report.total;
  const higher = view.comparison?.higher?.report.total;
  const estimateRange = view.comparison
    ? lower !== undefined && higher !== undefined && lower !== higher
      ? [lower, higher]
      : undefined
    : report.range;
  const plan = view.model.annual;
  const denomination = plan.currency ?? "EUR";
  const format = (
    amount: bigint,
    scale = COST_SCALE,
    up = false,
    exact = false,
  ) =>
    money(
      displayAmount(
        amount,
        scale,
        exact ? exactPlaces(amount, scale, 2) : 2,
        up,
      ),
      denomination,
    );
  const nisabValue = (low: bigint, high: bigint) => {
    if (low === high) return format(low, SCALE);
    if (high - low <= SCALE / 100n)
      return t(
        "annual-ui.about_amount",
        format((low + high) / 2n + SCALE / 200n, SCALE),
      );
    return t(
      "common.money_range_to",
      format(low, SCALE),
      format(high, SCALE, true),
    );
  };
  const showOutstanding = (value: bigint) =>
    report.status === "exact"
      ? format(value, COST_SCALE, false, true)
      : format(value + COST_SCALE / 200n);
  const resultLabel = {
    exact: t("annual-ui.outstanding_zakat_for_your_confirmed_dates"),
    estimate: t("annual-ui.estimated_outstanding_zakat"),
    partial: t("annual-ui.partial_estimate_for_assessed_dates"),
    insufficient: t("annual-ui.more_information_is_needed"),
  }[report.status];

  const output = el(
    "section",
    { class: "report annual-report" },
    el(
      "div",
      { class: "daily-card report-hero" },
      el("div", { class: "daily-bough", "aria-hidden": "true" }),
      el(
        "div",
        { class: "daily-header" },
        el(
          "h3",
          {
            class: "result-state",
            "data-state": report.status,
            tabindex: "-1",
          },
          resultLabel,
        ),
      ),
      el(
        "div",
        { class: "daily-content" },
        report.total === undefined
          ? null
          : el("p", { class: "total" }, showOutstanding(report.total)),
        estimateRange
          ? el(
              "div",
              { class: "estimate-range" },
              el(
                "strong",
                {},
                t(
                  "annual-ui.estimated_scenarios_to",
                  format(estimateRange[0] + COST_SCALE / 200n),
                  format(estimateRange[1] + COST_SCALE / 200n),
                ),
              ),
              el(
                "p",
                { class: "muted" },
                t("annual-ui.amounts_shown_are_the_smallest_and_largest"),
              ),
            )
          : null,
        report.status === "partial"
          ? el(
              "p",
              { class: "muted" },
              t("annual-ui.some_dates_still_need_review_and_are"),
            )
          : null,
        plan.started
          ? el(
              "p",
              { class: "muted" },
              t(
                "annual-ui.to_payments_through_nisab",
                localDateLabel(view.model.period.from),
                localDateLabel(view.model.period.to),
                localDateLabel(plan.paymentsThrough ?? view.model.period.to),
                view.model.policy.nisab === "lower"
                  ? t("annual-ui.nisab_lower_label")
                  : view.model.policy.nisab === "gold"
                    ? t("app.gold")
                    : t("app.silver"),
              ),
            )
          : null,
      ),
      report.total !== undefined
        ? button(
            t("annual-ui.print_report"),
            () => window.print(),
            "secondary print-button",
          )
        : !plan.started
          ? button(
              t("annual-ui.choose_the_period"),
              () => view.go(0),
              "primary print-button",
            )
          : !isBundledCurrency(denomination) &&
              report.rows.some((row) => row.missing === "valuation")
            ? button(
                t(
                  "annual-ui.enter_local_metal_price_cta",
                  isolate(denomination),
                ),
                () => view.openMarket(),
                "primary print-button",
              )
            : button(
                t("annual-ui.enter_your_past_savings"),
                () => view.go(1),
                "primary print-button",
              ),
    ),
    ...report.issues.map((issue) => el("p", { class: "notice" }, issue)),
  );

  const details = el(
    "details",
    { class: "record-section annual-audit", open: "" },
    el("summary", {}, t("annual-ui.calculation_by_date")),
  );
  const dates = el("tbody", {});
  for (const row of report.rows) {
    const price = row.threshold;
    const entry = plan.rows.find((item) => item.date === row.date);
    const wealth = entry?.wealth;
    const projection = view.comparison?.central.timeline.find(
      (line) => line.date === row.date,
    );
    dates.append(
      el(
        "tr",
        {},
        el("th", { scope: "row" }, el("bdi", {}, localDateLabel(row.date))),
        el(
          "td",
          { class: "assessment-evidence" },
          el("p", {}, row.issue ?? row.basis),
          row.missing === "balance"
            ? el(
                "p",
                {},
                button(
                  t("annual-ui.add_balance"),
                  () => view.openDate(row.date),
                  "secondary",
                ),
              )
            : row.missing === "valuation" && !isBundledCurrency(denomination)
              ? el(
                  "p",
                  {},
                  button(
                    t(
                      "annual-ui.enter_local_metal_price_cta",
                      isolate(denomination),
                    ),
                    () => view.openMarket(),
                    "secondary",
                  ),
                )
              : null,
          wealth
            ? el(
                "small",
                {},
                (wealth.kind === "estimate"
                  ? t("annual-ui.approximate_balance")
                  : t("annual-ui.balance")) +
                  amountRange(
                    wealth.value.min,
                    wealth.kind === "range" ? wealth.value.max : null,
                    denomination,
                  ),
              )
            : null,
          !wealth && projection?.amount && row.assessed !== undefined
            ? el(
                "small",
                {},
                projection.source +
                  " · " +
                  format(
                    (projection.amount.lo +
                      (projection.amount.hi ?? projection.amount.lo)) /
                      2n,
                    SCALE,
                  ),
              )
            : null,
          entry?.recent
            ? el(
                "small",
                {},
                t(
                  view.model.policy.recentSavings === "include-in-hawl"
                    ? "annual.recent_savings_included_above_note"
                    : "annual-ui.younger_independent_savings_excluded_eur",
                  money(entry.recent, denomination),
                ),
              )
            : null,
          row.caution
            ? el("small", { class: "row-caution" }, row.caution)
            : null,
          entry?.note ? el("small", {}, displayNote(entry.note)) : null,
          price &&
            !price.missing &&
            price.band.hi !== null &&
            price.band.hi >= price.band.lo
            ? el(
                "small",
                {},
                (price.approximate
                  ? t("annual-ui.estimated_nisab")
                  : t("annual-ui.historical_nisab")) +
                  nisabValue(price.band.lo, price.band.hi) +
                  " · " +
                  price.provenance.join(" · "),
              )
            : null,
          row.credit
            ? el(
                "small",
                {},
                t(
                  "annual-ui.payment_credited",
                  format(
                    row.credit,
                    COST_SCALE,
                    false,
                    report.status === "exact",
                  ),
                ),
              )
            : null,
          row.sensitivity
            ? el(
                "small",
                {},
                t("annual-ui.close_to_nisab_closer_statement_balance_or"),
              )
            : null,
        ),
        el(
          "td",
          { class: "assessment-amount" },
          row.outstanding === undefined
            ? t("assistant-ui.unresolved")
            : showOutstanding(row.outstanding),
        ),
      ),
    );
  }
  const table = el(
    "table",
    { class: "assessment-table" },
    el(
      "thead",
      {},
      el(
        "tr",
        {},
        el("th", { scope: "col" }, t("annual-ui.col_due_date")),
        el("th", { scope: "col" }, t("annual-ui.col_assessment")),
        el("th", { scope: "col" }, t("assistant-ui.outstanding")),
      ),
    ),
    dates,
  );
  details.append(
    el(
      "div",
      {
        class: "assessment-scroll",
        role: "region",
        "aria-label": t("annual-ui.calculation_by_date"),
      },
      table,
    ),
  );
  if (report.rows.length) output.append(details);
  output.append(
    el(
      "p",
      { class: "muted" },
      plan.schedule === "known"
        ? t("annual-ui.the_calculation_uses_the_dates_and_completed")
        : t("annual-ui.dates_use_civil_hijri_calendar_the_estimate"),
    ),
    el(
      "details",
      { class: "record-section" },
      el("summary", {}, t("annual-ui.calculation_rules_and_scholarly_sources")),
      el("p", {}, t("annual-ui.the_calculation_uses_of_eligible_savings_at")),
      el("p", {}, t("annual-ui.for_incomplete_records_use_the_dates_and")),
      el(
        "p",
        {},
        link(t("annual-ui.ibn_baz_on_uncertain_missed_years"), MISSED_YEARS),
        " · ",
        link(t("annual-ui.ibn_uthaymin_on_uncertain_balances"), MISSED_AMOUNTS),
      ),
    ),
  );
  section.append(output);
  if (view.comparison)
    section.append(
      comparisonPanel(
        view.model,
        view.comparison,
        view.save,
        view.openDate,
        view.openMarket,
      ),
    );
}
