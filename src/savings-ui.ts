import { annualDates, newAnnualRow, prepareAnnual } from "./annual";
import {
  annualForm as form,
  dateHelp,
  dateInput,
  dateText,
  formValue as value,
} from "./annual-input";
import { amountRange } from "./annual-report-ui";
import type { AnnualViewModel } from "./annual-ui";
import {
  dateWindowText,
  parseDateWindow,
  workingDate,
} from "./approximate-date";
import { displayHijri, ordinal } from "./calendar";
import { button, el, field, select, toggle, valueInput } from "./dom";
import {
  displayNote,
  isolate,
  localDateLabel,
  localDecimal,
  money,
  t,
} from "./i18n";
import type { FxDataset, MetalDataset } from "./market";
import { displayAmount, SCALE } from "./quantity";
import { reconstructionPanel } from "./reconstruction-ui";
import {
  isBundledCurrency,
  recentSavingsPolicy,
  type AnnualRow,
  type Save,
} from "./schema";

export function nisabHintForDate(
  model: Save,
  date: string,
  fx?: FxDataset,
  metals?: MetalDataset,
  exchange?: FxDataset,
  prepared?: ReturnType<typeof prepareAnnual>,
): string | undefined {
  const denomination = model.annual.currency ?? "EUR";
  const resolved =
    prepared ?? (fx ? prepareAnnual(model, fx, metals, exchange) : undefined);
  const threshold = resolved?.threshold(date, false);
  if (
    threshold &&
    !threshold.missing &&
    threshold.band.hi !== null &&
    threshold.band.hi >= threshold.band.lo
  ) {
    const mid = (threshold.band.lo + threshold.band.hi) / 2n;
    const formatted = money(
      displayAmount(mid + SCALE / 200n, SCALE, 2),
      denomination,
    );
    const benchmarkName =
      model.policy.nisab === "lower"
        ? t("annual-ui.nisab_lower_label")
        : model.policy.nisab === "gold"
          ? t("app.gold")
          : t("app.silver");
    return t("annual-ui.nisab_reference_hint", date, formatted, benchmarkName);
  }
  if (!isBundledCurrency(denomination)) {
    return t("annual-ui.nisab_local_missing_hint", isolate(denomination));
  }
  return undefined;
}

function nextUnfilledDate(model: Save, afterDate: string) {
  const filled = new Set(
    model.annual.rows
      .filter((entry) => entry.wealth || entry.eligibility === "none")
      .map((entry) => entry.date),
  );
  const dates = annualDates(model);
  const currentIdx = dates.indexOf(afterDate);
  return (
    dates.slice(currentIdx + 1).find((d) => !filled.has(d)) ??
    dates.find((d) => !filled.has(d)) ??
    ""
  );
}

function balanceForm(
  view: AnnualViewModel,
  row: AnnualRow,
  nisabHintText?: string,
) {
  const { model, save, edit } = view;
  const plan = model.annual;
  const denomination = plan.currency ?? "EUR";
  const known = plan.schedule === "known";
  const wasUnfilled = !row.wealth && row.eligibility !== "none";
  const defaultKind = row.wealth?.kind ?? (known ? "exact" : "estimate");
  const kind = select("kind", defaultKind, [
    ["estimate", t("annual-ui.approximate")],
    ["exact", t("annual-ui.exact")],
    ["range", t("annual-ui.range")],
    ["unknown", t("annual-ui.unknown")],
  ]);
  const lower = valueInput("wealthMin", row.wealth?.value.min ?? "");
  const upper = field(
    t("annual-ui.highest_amount", isolate(denomination)),
    valueInput(
      "wealthMax",
      row.wealth?.kind === "range" ? row.wealth.value.max! : "",
    ),
  );
  const recent = field(
    t("annual-ui.recent_savings_included_above", isolate(denomination)),
    valueInput("recentMin", row.recent ?? ""),
  );
  const recentRule = select(
    "recentSavingsPolicy",
    model.policy.recentSavings ?? "review",
    [
      ["review", t("annual.recent_policy_review")],
      ["mature-only", t("annual.recent_policy_mature_only")],
      ["include-in-hawl", t("annual.recent_policy_include_in_hawl")],
    ],
  );
  const recentRuleField = field(t("annual.recent_policy_label"), recentRule);
  const eligibility = select("eligibility", row.eligibility, [
    ["estimate", t("annual-ui.estimate_from_the_balance_and_historical_nisab")],
    ["established", t("annual-ui.know_hawl_completed_while_held_nisab")],
    ["none", t("annual-ui.know_there_was_no_obligation_for_this")],
    ["review", t("annual-ui.unsure_after_major_change")],
  ]);
  const lowField = field(
    t("annual-ui.savings_or_lower_amount", isolate(denomination)),
    lower,
  );
  function showFields() {
    const applies =
      eligibility.value === "estimate" || eligibility.value === "established";
    lowField.hidden = !applies || kind.value === "unknown";
    upper.hidden = !applies || kind.value !== "range";
    recent.hidden = !applies || kind.value === "unknown";
    recentRuleField.hidden = !applies || kind.value === "unknown";
  }
  kind.addEventListener("change", showFields);
  eligibility.addEventListener("change", showFields);
  showFields();

  const hasMoreOptions =
    Boolean(row.recent) ||
    Boolean(row.note) ||
    row.eligibility !== (known ? "established" : "estimate");

  const saveRow = (saved: AnnualRow, recentPolicyValue?: string) => {
    const nextRows = [
      ...plan.rows.filter((entry) => entry.date !== row.date),
      saved,
    ];
    const nextModel: Save = {
      ...model,
      policy: {
        ...model.policy,
        ...(recentPolicyValue
          ? { recentSavings: recentSavingsPolicy.parse(recentPolicyValue) }
          : {}),
      },
      annual: {
        ...plan,
        rows: nextRows,
      },
    };
    const nextDate =
      wasUnfilled && !known ? nextUnfilledDate(nextModel, row.date) : "";
    save(nextModel, t("annual-ui.savings_saved"), undefined, nextDate);
  };

  const quickNoneButton = button(
    t("annual-ui.mark_no_zakat"),
    () => {
      saveRow({
        ...row,
        eligibility: "none",
        wealth: undefined,
        recent: undefined,
      });
    },
    "secondary",
  );
  const cancelButton = button(
    t("editors.cancel"),
    () => edit(undefined),
    "text-button",
  );

  const hintNode = el(
    "p",
    { class: "nisab-hint", "data-nisab-date": row.date },
    nisabHintText ?? "",
  );
  if (!nisabHintText) hintNode.hidden = true;

  return form(
    t("annual-ui.savings_for", row.date),
    [
      hintNode,
      el(
        "div",
        { class: "fields two" },
        lowField,
        field(t("annual-ui.how_well_do_you_know_the_amount"), kind),
      ),
      upper,
      el(
        "details",
        {
          class: "inline-help",
          ...(hasMoreOptions ? { open: "" } : {}),
        },
        el("summary", {}, t("annual-ui.recent_savings_or_major_change")),
        field(t("annual-ui.eligibility"), eligibility),
        el(
          "p",
          { class: "muted" },
          t("annual-ui.exclude_known_independent_savings_that_were_still"),
        ),
        recent,
        recentRuleField,
        field(
          t("annual-ui.note_optional"),
          valueInput("note", displayNote(row.note)),
        ),
      ),
    ],
    t("annual-ui.save_savings"),
    (data) => {
      const status = eligibility.value as AnnualRow["eligibility"];
      const classification = kind.value as
        NonNullable<AnnualRow["wealth"]>["kind"] | "unknown";
      const applies = status === "estimate" || status === "established";
      const low = value(data, "wealthMin");
      const wealth =
        applies && classification !== "unknown" && low !== ""
          ? {
              kind: classification,
              value: {
                min: low,
                max:
                  classification === "range" ? value(data, "wealthMax") : low,
              },
            }
          : undefined;
      saveRow(
        {
          ...row,
          eligibility: status,
          wealth,
          recent: wealth ? value(data, "recentMin") || undefined : undefined,
          note: value(data, "note"),
        },
        recentRule.value,
      );
    },
    [quickNoneButton, cancelButton],
  );
}

function interruptions({ model, save }: AnnualViewModel) {
  const plan = model.annual;
  return el(
    "details",
    {
      class: "record-section",
      ...(plan.interruptions.length ? { open: "" } : {}),
    },
    el("summary", {}, t("annual-ui.periods_when_savings_fell_below_nisab")),
    el(
      "p",
      { class: "muted" },
      t("annual-ui.use_the_dates_you_know_or_reasonably"),
    ),
    ...plan.interruptions.map((row) =>
      el(
        "p",
        {},
        row.resumed
          ? t(
              "common.date_to",
              row.drop ? dateWindowText(row.drop) : row.from,
              row.recovery ? dateWindowText(row.recovery) : row.resumed,
            )
          : (row.drop ? dateWindowText(row.drop) : row.from) +
              (row.belowThrough
                ? t("annual-ui.below_nisab_through", row.belowThrough)
                : t("annual-ui.recovery_date_unknown")),
        button(
          t("annual-ui.remove_interruption"),
          () =>
            save(
              {
                ...model,
                annual: {
                  ...plan,
                  interruptions: plan.interruptions.filter(
                    (entry) => entry !== row,
                  ),
                },
              },
              t("annual-ui.interruption_removed"),
            ),
          "text-button",
        ),
      ),
    ),
    form(
      t("annual-ui.add_savings_interruption"),
      [
        el(
          "div",
          { class: "fields two" },
          field(t("annual-ui.fell_below_nisab"), dateText("from", "", true)),
          field(
            t("annual-ui.reached_nisab_again_if_known"),
            dateText("resumed"),
          ),
          field(
            t("annual-ui.preferred_drop_date_optional"),
            dateInput("preferredDrop"),
          ),
          field(
            t("annual-ui.preferred_recovery_date_optional"),
            dateInput("preferredRecovery"),
          ),
        ),
        el("p", { class: "muted" }, dateHelp()),
        toggle(
          "below",
          t("annual-ui.savings_stayed_below_nisab_through", model.period.to),
          false,
        ),
      ],
      t("annual-ui.add_interruption"),
      (data) => {
        const drop = parseDateWindow(
          value(data, "from"),
          value(data, "preferredDrop"),
          model.policy.offsets[0],
        );
        const resumedInput = value(data, "resumed");
        const recovery = resumedInput
          ? parseDateWindow(
              resumedInput,
              value(data, "preferredRecovery"),
              model.policy.offsets[0],
            )
          : undefined;
        const from = workingDate(drop);
        const resumed = recovery ? workingDate(recovery) : undefined;
        const belowThrough = data.has("below") ? model.period.to : undefined;
        if (resumed && belowThrough)
          throw new Error(
            t("annual-ui.choose_recovery_date_or_confirm_savings_stayed"),
          );
        if (
          drop.from < (plan.start?.from ?? model.period.from) ||
          drop.to > model.period.to ||
          (recovery && recovery.to > model.period.to)
        )
          throw new Error(
            t("annual-ui.enter_interruption_dates_within_this_review_period"),
          );
        const interruptionsList = [
          ...plan.interruptions,
          { from, resumed, belowThrough, drop, recovery },
        ].sort((a, b) => a.from.localeCompare(b.from));
        save(
          { ...model, annual: { ...plan, interruptions: interruptionsList } },
          t("annual-ui.interruption_saved_check_the_revised_due_dates"),
          1,
        );
      },
    ),
  );
}

export function savingsStage(view: AnnualViewModel, section: HTMLElement) {
  const { model, edit, save } = view;
  const plan = model.annual;
  const denomination = plan.currency ?? "EUR";
  const known = plan.schedule === "known";
  const dates = annualDates(model);
  const entries = new Map(plan.rows.map((row) => [row.date, row]));
  const forgotten = plan.rows.filter((row) => !dates.includes(row.date));
  if (!plan.started) {
    section.append(
      el("p", {}, t("annual-ui.choose_the_historical_period_to_see_the")),
      button(t("annual-ui.choose_the_period"), () => view.go(0)),
    );
    return;
  }
  const filledCount = dates.filter((date) => {
    const entry = entries.get(date);
    return Boolean(entry?.wealth || entry?.eligibility === "none");
  }).length;
  section.append(
    el(
      "p",
      { class: "intro" },
      known
        ? t("annual-ui.enter_the_eligible_savings_you_had_at")
        : t("annual-ui.enter_the_eligible_savings_you_had_near"),
    ),
  );
  if (dates.length) {
    section.append(
      el(
        "p",
        { class: "progress-pill" },
        t(
          "annual-ui.dates_filled_progress",
          localDecimal(String(filledCount)),
          localDecimal(String(dates.length)),
        ),
      ),
    );
  }
  if (known)
    section.append(
      form(
        t("annual-ui.add_an_actual_due_date"),
        [field(t("annual-ui.actual_due_date"), dateInput("date", "", true))],
        t("annual-ui.add_due_date"),
        (data) => {
          const date = value(data, "date");
          if (date < model.period.from || date > model.period.to)
            throw new Error(t("annual-ui.choose_date_in_the_review_period"));
          if (!entries.has(date))
            save(
              {
                ...model,
                annual: {
                  ...plan,
                  rows: [...plan.rows, newAnnualRow(date, true)],
                },
              },
              "",
            );
          edit(date);
        },
      ),
    );
  if (!dates.length && !known)
    section.append(
      el(
        "p",
        { class: "callout" },
        t("annual-ui.there_are_no_assessment_dates_on_the"),
      ),
    );
  if (!known && plan.start && plan.start.from !== plan.start.to)
    section.append(
      el(
        "p",
        { class: "muted" },
        t(
          "annual-ui.working_first_date_other_dates_in_through",
          model.period.from,
          plan.start.from,
          plan.start.to,
        ),
      ),
    );
  const prepared = view.fx
    ? prepareAnnual(model, view.fx, view.metals, view.exchange)
    : undefined;
  const hintForDate = (date: string) =>
    nisabHintForDate(
      model,
      date,
      view.fx,
      view.metals,
      view.exchange,
      prepared,
    );
  for (const date of dates) {
    const row = entries.get(date);
    const wealth = row?.wealth;
    const summary = wealth
      ? (wealth.kind === "estimate" ? t("annual-ui.about") : "") +
        amountRange(
          wealth.value.min,
          wealth.kind === "range" ? wealth.value.max : null,
          denomination,
        )
      : row?.eligibility === "none"
        ? t("annual-ui.no_zakat_due")
        : t("annual-ui.savings_unknown");
    const isFilled = Boolean(wealth || row?.eligibility === "none");
    const isEditing = view.editDate === date;
    const action = isEditing
      ? null
      : button(
          isFilled ? t("annual-ui.edit_savings") : t("annual-ui.add_balance"),
          () => edit(date),
          isFilled ? "text-button" : "secondary",
        );
    if (action)
      action.setAttribute("aria-label", t("annual-ui.edit_savings_for", date));
    const remove = button(
      t("annual-ui.remove_date"),
      () =>
        save(
          {
            ...model,
            annual: {
              ...plan,
              rows: plan.rows.filter((entry) => entry.date !== date),
            },
          },
          t("annual-ui.date_removed"),
        ),
      "text-button",
    );
    remove.setAttribute("aria-label", t("annual-ui.remove_date_2", date));
    section.append(
      el(
        "div",
        { class: isFilled ? "annual-row is-filled" : "annual-row" },
        el(
          "div",
          { class: "annual-line" },
          el(
            "div",
            {},
            el("strong", {}, el("bdi", {}, localDateLabel(date))),
            known
              ? null
              : el(
                  "small",
                  {},
                  displayHijri(ordinal(date), model.policy.offsets[0]),
                ),
          ),
          el(
            "span",
            { class: isFilled ? "row-summary is-done" : "row-summary" },
            summary,
          ),
          action || known
            ? el("div", { class: "actions" }, action, known ? remove : null)
            : null,
        ),
        isEditing
          ? balanceForm(
              view,
              row ?? newAnnualRow(date, known),
              hintForDate(date),
            )
          : null,
      ),
    );
  }
  if (forgotten.length)
    section.append(
      el(
        "div",
        { class: "callout" },
        el("h3", {}, t("annual-ui.balances_outside_this_schedule")),
        el("p", {}, t("annual-ui.use_these_records_to_update_the_new")),
        ...forgotten.map((row) =>
          el(
            "p",
            {},
            localDateLabel(row.date) +
              (row.wealth
                ? " · " +
                  amountRange(
                    row.wealth.value.min,
                    row.wealth.kind === "range" ? row.wealth.value.max : null,
                    denomination,
                  )
                : ""),
            button(
              t("annual-ui.remove_saved_balance"),
              () =>
                save(
                  {
                    ...model,
                    annual: {
                      ...plan,
                      rows: plan.rows.filter(
                        (entry) => entry.date !== row.date,
                      ),
                    },
                  },
                  t("annual-ui.saved_balance_removed"),
                ),
              "text-button",
            ),
          ),
        ),
      ),
    );
  section.append(reconstructionPanel(model, save));
  if (!known) section.append(interruptions(view));
}
