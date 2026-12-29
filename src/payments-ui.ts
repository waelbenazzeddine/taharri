import { annualDates } from "./annual";
import {
  annualForm as form,
  dateHelp,
  dateInput,
  dateText,
  formValue as value,
} from "./annual-input";
import type { AnnualViewModel } from "./annual-ui";
import { parseDateWindow } from "./approximate-date";
import { button, el, field, select, toggle, valueInput } from "./dom";
import { isolate, t } from "./i18n";
import type { Payment } from "./schema";

function paymentForm({ model, save }: AnnualViewModel) {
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
        field(
          t("annual-ui.amount_paid_eur").replace(
            "EUR",
            isolate(model.annual.currency ?? "EUR"),
          ),
          valueInput("paymentMin", ""),
        ),
        field(t("annual-ui.assessment_this_payment_covered"), dueSelect),
      ),
      field(t("annual-ui.date_paid_if_known"), paidOn),
      toggle(
        "confirmed",
        t("annual-ui.this_was_valid_zakat_for_the_selected"),
        false,
      ),
      el(
        "details",
        { class: "inline-help" },
        el("summary", {}, t("annual-ui.more_payment_options")),
        el(
          "div",
          { class: "fields two" },
          field(
            t("annual-ui.upper_estimate_if_using_range"),
            valueInput("paymentMax", ""),
          ),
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
        ),
        toggle(
          "approximate",
          t("annual-ui.the_payment_amount_is_approximate"),
          false,
        ),
        el(
          "p",
          { class: "muted" },
          t("annual-ui.you_can_leave_the_date_or_amount", dateHelp()),
        ),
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

export function paymentsStage(view: AnnualViewModel, section: HTMLElement) {
  const { model, save } = view;
  const plan = model.annual;
  const hasPayments = model.payments.length > 0;
  if (plan.started && !hasPayments) {
    section.append(
      el(
        "div",
        { class: "callout quick-path" },
        el("p", {}, t("annual-ui.no_payments_fast_path_hint")),
        button(
          t("annual-ui.no_payments_skip_to_estimate"),
          () => {
            save(
              {
                ...model,
                policy: { ...model.policy, paymentsComplete: true },
                annual: {
                  ...plan,
                  paymentsThrough: plan.paymentsThrough ?? model.period.to,
                },
              },
              "",
              3,
            );
          },
          "primary",
        ),
      ),
    );
  }
  const openReviewSettings =
    hasPayments ||
    Boolean(plan.paymentsThrough && plan.paymentsThrough !== model.period.to);
  section.append(
    hasPayments
      ? el(
          "div",
          {},
          el(
            "p",
            { class: "intro" },
            t("annual-ui.record_each_earlier_payment_once_confirm_which"),
          ),
          paymentForm(view),
        )
      : el(
          "details",
          { class: "record-section" },
          el("summary", {}, t("annual-ui.yes_paid_some_zakat")),
          el(
            "p",
            { class: "muted" },
            t("annual-ui.record_each_earlier_payment_once_confirm_which"),
          ),
          paymentForm(view),
        ),
    ...(hasPayments ? [view.detailedPayments] : []),
    el(
      "details",
      {
        class: "record-section",
        ...(openReviewSettings ? { open: "" } : {}),
      },
      el("summary", {}, t("annual-ui.payment_review_settings")),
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
              policy: {
                ...model.policy,
                paymentsComplete: data.has("complete"),
              },
              annual: { ...plan, paymentsThrough: through },
            },
            t("annual-ui.payment_review_saved"),
          );
        },
      ),
    ),
    view.prices,
  );
}
