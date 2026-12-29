import { currencyLocked } from "./annual";
import {
  annualForm as form,
  dateHelp,
  dateInput,
  dateText,
  formValue as value,
} from "./annual-input";
import type { AnnualViewModel } from "./annual-ui";
import {
  dateWindowText,
  parseDateWindow,
  reviewStart,
} from "./approximate-date";
import { anniversary, civil, ordinal, toHijri } from "./calendar";
import { marketMeta } from "./dataset-store";
import { button, el, field, select } from "./dom";
import { localDecimal, t } from "./i18n";
import {
  benchmark,
  calculationCurrency,
  isBundledCurrency,
  isSecondaryCurrency,
} from "./schema";
import { localDate } from "./storage";

/**
 * Returns four quick-pick calendar years guaranteed to yield at least one
 * completed lunar year on or before `through` (avoiding empty schedules during
 * January-June when `currentYear - 1` has a July 2 midpoint).
 */
export function validQuickYears(through: string, offset = 0): string[] {
  const baseYear = Number(through.slice(0, 4));
  let latestValid = baseYear - 1;
  for (let candidate = baseYear - 1; candidate >= baseYear - 3; candidate--) {
    const startWindow = parseDateWindow(String(candidate), "", offset);
    const from = reviewStart(startWindow, through);
    const anchor = toHijri(ordinal(from), offset);
    const firstDue = civil(anniversary(anchor, anchor.year + 1, offset));
    if (firstDue <= through) {
      latestValid = candidate;
      break;
    }
  }
  return [latestValid, latestValid - 1, latestValid - 2, latestValid - 4].map(
    String,
  );
}

export function periodStage(view: AnnualViewModel) {
  const { model, save } = view;
  const plan = model.annual;
  const currentOffset = String(model.policy.offsets[0] ?? 0);
  const start = dateText(
    "from",
    plan.start
      ? dateWindowText(plan.start)
      : plan.started
        ? plan.yearOnly
          ? model.period.from.slice(0, 4)
          : model.period.from
        : "",
    true,
  );
  const quickYears = validQuickYears(
    model.period.to || localDate(),
    model.policy.offsets[0] ?? 0,
  );
  const chips: HTMLButtonElement[] = [];
  const syncChips = () => {
    const trimmed = start.value.trim();
    for (const chip of chips) {
      chip.setAttribute(
        "aria-pressed",
        String(chip.getAttribute("aria-label") === trimmed),
      );
    }
  };
  const quickStart = el(
    "div",
    { class: "quick-years" },
    el(
      "span",
      { class: "quick-years-label" },
      t("annual-ui.quick_start_years"),
    ),
    ...quickYears.map((year) => {
      const chip = button(
        localDecimal(year),
        () => {
          start.value = year;
          syncChips();
          start.focus();
        },
        "chip-button",
      );
      chip.setAttribute("aria-label", year);
      chip.setAttribute("aria-pressed", String(start.value.trim() === year));
      chips.push(chip);
      return chip;
    }),
  );
  start.addEventListener("input", syncChips);

  const hasAdvancedPeriod =
    plan.schedule === "known" ||
    Boolean(plan.start?.preferred) ||
    currentOffset !== "0" ||
    model.policy.nisab !== "lower";
  const editor = form(
    t("annual-ui.historical_period"),
    [
      el("p", { class: "muted period-hint" }, t("annual-ui.period_hint")),
      el(
        "div",
        { class: "fields two" },
        field(t("annual-ui.first_date_or_year"), start),
        field(t("app.review_through"), dateInput("to", model.period.to, true)),
      ),
      quickStart,
      view.currencyControl ?? el("span", { hidden: "" }),
      el(
        "details",
        {
          class: "inline-help",
          ...(hasAdvancedPeriod ? { open: "" } : {}),
        },
        el("summary", {}, t("annual-ui.more_date_options")),
        el(
          "div",
          { class: "fields two" },
          field(
            t("annual-ui.assessment_dates"),
            select("schedule", plan.schedule, [
              ["estimate", t("annual-ui.estimate_lunar_anniversaries")],
              ["known", t("annual-ui.know_all_my_actual_due_dates")],
            ]),
          ),
          field(
            t("annual-ui.preferred_first_date_optional"),
            dateInput("preferred", plan.start?.preferred ?? ""),
          ),
          field(
            t("annual-ui.hijri_calendar_offset"),
            select("calendarOffset", currentOffset, [
              ["0", t("annual-ui.hijri_offset_0")],
              ["-2", t("annual-ui.hijri_offset_m2")],
              ["-1", t("annual-ui.hijri_offset_m1")],
              ["1", t("annual-ui.hijri_offset_p1")],
              ["2", t("annual-ui.hijri_offset_p2")],
            ]),
          ),
          field(
            t("app.monetary_nisab"),
            select("periodNisab", model.policy.nisab, [
              ["lower", t("app.lower_of_gold_and_silver")],
              ["silver", t("app.silver")],
              ["gold", t("app.gold")],
            ]),
          ),
        ),
        el("p", {}, dateHelp()),
        el("p", {}, t("annual-ui.approximate_date_midpoint_note")),
      ),
    ],
    t("annual-ui.continue_to_savings"),
    (data) => {
      const first = value(data, "from");
      const to = value(data, "to");
      const current = plan.currency ?? "EUR";
      const rawCurrency = value(data, "currency") || current;
      const currency = calculationCurrency.parse(
        rawCurrency === "CUSTOM"
          ? value(data, "customCurrency").toUpperCase()
          : rawCurrency,
      );
      if (currency !== current && currencyLocked(model))
        throw new Error(
          t("market-panel.start_new_calculation_to_change_currency"),
        );
      const offset = Number(value(data, "calendarOffset") || "0");
      const nisab = benchmark.parse(
        value(data, "periodNisab") || model.policy.nisab,
      );
      const schedule =
        value(data, "schedule") === "known" ? "known" : "estimate";
      const startWindow = parseDateWindow(
        first,
        value(data, "preferred"),
        offset,
      );
      if (
        startWindow.from > to ||
        (startWindow.preferred && startWindow.preferred > to)
      )
        throw new Error(t("annual-ui.the_first_date_or_preferred_date_must"));
      const from =
        schedule === "known" ? startWindow.from : reviewStart(startWindow, to);
      const periodChanged =
        from !== model.period.from ||
        to !== model.period.to ||
        offset !== model.policy.offsets[0];
      const paymentsThrough =
        plan.paymentsThrough && plan.paymentsThrough >= to
          ? plan.paymentsThrough
          : undefined;
      const currencyChanged = currency !== current;
      const bundled = isBundledCurrency(currency);
      save(
        {
          ...model,
          period: { from, to },
          metalDataset: currencyChanged
            ? bundled
              ? (model.metalDataset ?? marketMeta.metals.version)
              : undefined
            : model.metalDataset,
          policy: {
            ...model.policy,
            nisab,
            offsets: [offset],
            paymentsComplete: model.policy.paymentsComplete && !periodChanged,
          },
          annual: {
            ...plan,
            started: true,
            schedule,
            yearOnly: undefined,
            start: startWindow,
            paymentsThrough,
            ...(currencyChanged
              ? {
                  currency: currency === "EUR" ? undefined : currency,
                  currencyDataset: isSecondaryCurrency(currency)
                    ? view.currencyVersions[currency]
                    : undefined,
                }
              : {}),
          },
        },
        "",
        1,
      );
    },
  );
  editor.classList.add("period-form");
  return editor;
}
