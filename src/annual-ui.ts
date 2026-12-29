import { displayNote, isolate, localDateLabel, t } from "./i18n";
import { annualDates, currencyLocked, newAnnualRow } from "./annual";
import {
  annualForm as form,
  dateHelp,
  dateText,
  formValue as value,
} from "./annual-input";
import { amountRange, annualResults } from "./annual-report-ui";
import {
  dateWindowText,
  parseDateWindow,
  reviewStart,
  workingDate,
} from "./approximate-date";
import { reconstructionPanel } from "./assistant-ui";
import { displayHijri, ordinal } from "./calendar";
import { button, el, field, select, toggle, valueInput } from "./dom";
import type { FxDataset, MetalDataset } from "./market";
import {
  calculationCurrency,
  recentSavingsPolicy,
  type AnnualRow,
  type CalculationCurrency,
  type Payment,
  type Save,
} from "./schema";
import { localDate } from "./storage";
import type { Comparison } from "./scenarios";

type View = {
  model: Save;
  step: number;
  save: (model: Save, message: string, next?: number) => void;
  go: (step: number) => void;
  editDate?: string;
  edit: (date?: string) => void;
  prices: HTMLElement;
  detailedPayments: HTMLElement;
  metals?: MetalDataset;
  fx?: FxDataset;
  exchange?: FxDataset;
  currencyVersions: Readonly<Partial<Record<CalculationCurrency, string>>>;
  currencyControl: HTMLElement | null;
  comparison?: Comparison;
  comparing?: boolean;
  comparisonFailed?: boolean;
  retryComparison: () => void;
};

const headings = () => [
  t("annual-ui.choose_the_period"),
  t("annual-ui.enter_your_past_savings"),
  t("annual-ui.review_previous_payments"),
  t("annual-ui.your_missed_zakat"),
];

function dateInput(name: string, initial = "", required = false) {
  const input = valueInput(name, initial, "date", required);
  input.max = localDate();
  return input;
}

function period(view: View) {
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
  const editor = form(
    t("annual-ui.historical_period"),
    [
      el(
        "div",
        { class: "fields two" },
        field(t("annual-ui.first_date_or_year"), start),
        field(t("app.review_through"), dateInput("to", model.period.to, true)),
        field(
          t("annual-ui.preferred_first_date_optional"),
          dateInput("preferred", plan.start?.preferred ?? ""),
        ),
        view.currencyControl ?? el("span", { hidden: "" }),
      ),
      field(
        t("annual-ui.assessment_dates"),
        select("schedule", plan.schedule, [
          ["estimate", t("annual-ui.estimate_lunar_anniversaries")],
          ["known", t("annual-ui.know_all_my_actual_due_dates")],
        ]),
      ),
      el("p", { class: "muted period-hint" }, t("annual-ui.period_hint")),
      el(
        "details",
        {
          class: "inline-help",
          ...(currentOffset !== "0" ? { open: "" } : {}),
        },
        el("summary", {}, t("annual-ui.date_formats")),
        el("p", {}, dateHelp()),
        el("p", {}, t("annual-ui.approximate_date_midpoint_note")),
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
      ),
    ],
    t("annual-ui.continue_to_savings"),
    (data) => {
      const first = value(data, "from");
      const to = value(data, "to");
      const current = plan.currency ?? "EUR";
      const currency = calculationCurrency.parse(
        value(data, "currency") || current,
      );
      if (currency !== current && currencyLocked(model))
        throw new Error(
          t("market-panel.start_new_calculation_to_change_currency"),
        );
      const offset = Number(value(data, "calendarOffset") || "0");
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
      save(
        {
          ...model,
          period: { from, to },
          policy: {
            ...model.policy,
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
            ...(currency === current
              ? {}
              : {
                  currency: currency === "EUR" ? undefined : currency,
                  currencyDataset: view.currencyVersions[currency],
                }),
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

function balances(view: View, section: HTMLElement) {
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
  section.append(
    el(
      "p",
      { class: "intro" },
      known
        ? t("annual-ui.enter_the_eligible_savings_you_had_at")
        : t("annual-ui.enter_the_eligible_savings_you_had_near"),
    ),
  );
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
        { class: "callout" },
        t(
          "annual-ui.working_first_date_other_dates_in_through",
          model.period.from,
          plan.start.from,
          plan.start.to,
        ),
      ),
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
    const action = button(
      t("annual-ui.edit_savings"),
      () => edit(date),
      "text-button",
    );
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
        { class: "annual-row" },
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
          el("span", {}, summary),
          el("div", { class: "actions" }, action, known ? remove : null),
        ),
        view.editDate === date
          ? balanceForm(view, row ?? newAnnualRow(date, known))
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

function balanceForm(view: View, row: AnnualRow) {
  const { model, save } = view;
  const plan = model.annual;
  const kind = select("kind", row.wealth?.kind ?? "unknown", [
    ["unknown", t("annual-ui.unknown")],
    ["estimate", t("annual-ui.approximate")],
    ["exact", t("annual-ui.exact")],
    ["range", t("annual-ui.range")],
  ]);
  const lower = valueInput("wealthMin", row.wealth?.value.min ?? "");
  const upper = field(
    t("annual-ui.highest_amount_eur").replace(
      "EUR",
      isolate(view.model.annual.currency ?? "EUR"),
    ),
    valueInput(
      "wealthMax",
      row.wealth?.kind === "range" ? row.wealth.value.max! : "",
    ),
  );
  const recent = field(
    t("annual-ui.recent_savings_included_above_eur").replace(
      "EUR",
      isolate(view.model.annual.currency ?? "EUR"),
    ),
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
    t("annual-ui.savings_or_lower_amount_eur").replace(
      "EUR",
      isolate(view.model.annual.currency ?? "EUR"),
    ),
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
  return form(
    t("annual-ui.savings_for", row.date),
    [
      el(
        "div",
        { class: "fields two" },
        field(t("annual-ui.how_well_do_you_know_the_amount"), kind),
        field(t("annual-ui.eligibility"), eligibility),
      ),
      el("div", { class: "fields two" }, lowField, upper),
      el(
        "details",
        {},
        el("summary", {}, t("annual-ui.recent_savings_or_major_change")),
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
        applies && classification !== "unknown"
          ? {
              kind: classification,
              value: {
                min: low,
                max:
                  classification === "range" ? value(data, "wealthMax") : low,
              },
            }
          : undefined;
      const saved: AnnualRow = {
        ...row,
        eligibility: status,
        wealth,
        recent: wealth ? value(data, "recentMin") || undefined : undefined,
        note: value(data, "note"),
      };
      save(
        {
          ...model,
          policy: {
            ...model.policy,
            recentSavings: recentSavingsPolicy.parse(recentRule.value),
          },
          annual: {
            ...plan,
            rows: [
              ...plan.rows.filter((entry) => entry.date !== row.date),
              saved,
            ],
          },
        },
        t("annual-ui.savings_saved"),
      );
    },
  );
}

function interruptions({ model, save }: View) {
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

function paymentForm({ model, save }: View) {
  const plan = model.annual;
  const dates = annualDates(model);
  const dueSelect = select("due", "", [
    ["", t("annual-ui.unknown")],
    ...dates.map((date) => [date, date] as const),
  ]);
  const paidOn = dateText("paid");
  return form(
    t("annual-ui.record_past_payment"),
    [
      el(
        "div",
        { class: "fields two" },
        field(t("annual-ui.assessment_this_payment_covered"), dueSelect),
        field(t("annual-ui.date_paid_if_known"), paidOn),
        field(
          t("annual-ui.preferred_payment_date_optional"),
          dateInput("preferred"),
        ),
        field(
          t("annual-ui.payment_kind"),
          select("kind", "zakat", [
            ["zakat", t("annual-ui.zakat_or_possible_zakat")],
            ["charity", t("annual-ui.voluntary_charity")],
          ]),
        ),
        field(
          t("annual-ui.amount_paid_eur").replace(
            "EUR",
            isolate(model.annual.currency ?? "EUR"),
          ),
          valueInput("paymentMin", ""),
        ),
        field(
          t("annual-ui.upper_estimate_if_using_range"),
          valueInput("paymentMax", ""),
        ),
      ),
      el(
        "p",
        { class: "muted" },
        t("annual-ui.you_can_leave_the_date_or_amount", dateHelp()),
      ),
      toggle(
        "approximate",
        t("annual-ui.the_payment_amount_is_approximate"),
        false,
      ),
      toggle(
        "confirmed",
        t("annual-ui.this_was_valid_zakat_for_the_selected"),
        false,
      ),
    ],
    t("annual-ui.record_payment"),
    (data) => {
      const charity = value(data, "kind") === "charity";
      const due = charity ? undefined : value(data, "due") || undefined;
      const raw = value(data, "paid");
      const when = raw
        ? parseDateWindow(
            raw,
            value(data, "preferred"),
            model.policy.offsets[0],
          )
        : undefined;
      const known = data.has("confirmed") && Boolean(due) && !charity;
      if (known && when && when.to < due!)
        throw new Error(
          t("annual-ui.use_detailed_payment_allocation_for_an_advance"),
        );
      const first = when?.from ?? (known ? due : undefined);
      const last =
        when?.to ??
        (known ? (plan.paymentsThrough ?? model.period.to) : undefined);
      const lower = value(data, "paymentMin");
      const min = lower || "0";
      const max = value(data, "paymentMax") || lower || null;
      const payment: Payment = {
        id: crypto.randomUUID(),
        unit: model.annual.currency ?? "EUR",
        due,
        kind: charity ? "charity" : known ? "zakat" : "unallocated",
        confirmed: known,
        from: first,
        to: last,
        when,
        approximate: data.has("approximate") || min !== max,
        value: { min, max },
        note: "",
      };
      save(
        { ...model, payments: [...model.payments, payment] },
        t("annual-ui.payment_recorded"),
      );
    },
  );
}

function payments(view: View, section: HTMLElement) {
  const { model, save } = view;
  const plan = model.annual;
  section.append(
    el(
      "p",
      { class: "intro" },
      t("annual-ui.record_each_earlier_payment_once_confirm_which"),
    ),
    form(
      t("annual-ui.payment_review_settings"),
      [
        field(
          t("annual-ui.count_payments_through"),
          dateInput("through", plan.paymentsThrough ?? model.period.to, true),
        ),
        toggle(
          "complete",
          t("annual-ui.have_accounted_for_all_past_payments_or"),
          model.policy.paymentsComplete,
        ),
      ],
      t("annual-ui.save_payment_review"),
      (data) => {
        const through = value(data, "through");
        if (through < model.period.to)
          throw new Error(t("annual-ui.the_payment_cutoff_must_be_on_or"));
        save(
          {
            ...model,
            policy: { ...model.policy, paymentsComplete: data.has("complete") },
            annual: { ...plan, paymentsThrough: through },
          },
          t("annual-ui.payment_review_saved"),
        );
      },
    ),
    paymentForm(view),
    view.detailedPayments,
    view.prices,
  );
}

export function annualView(view: View) {
  const section = el(
    "section",
    { class: "stage annual-stage" },
    el("h2", {}, headings()[view.step]),
  );
  if (view.step === 0) section.append(period(view));
  if (view.step === 1) balances(view, section);
  if (view.step === 2) payments(view, section);
  if (view.step === 3) annualResults(view, section);
  if (view.step > 0)
    section.append(
      el(
        "div",
        { class: "actions continuation" },
        button(t("app.back"), () => view.go(view.step - 1)),
        view.step === 1
          ? button(
              t("annual-ui.continue_to_payments"),
              () => view.go(2),
              "primary",
            )
          : view.step === 2
            ? button(
                t("annual-ui.review_estimate"),
                () => view.go(3),
                "primary",
              )
            : null,
      ),
    );
  return section;
}
