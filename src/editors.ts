import { displayNote, localDateLabel, localDecimal, t } from "./i18n";
import { button, el, field, formData, select, toggle, valueInput } from "./dom";
import {
  bundledCurrencies,
  isBundledCurrency,
  type Range,
  type RowKey,
  type Save,
} from "./schema";
import { unknownRange, validationMessage } from "./storage";

export const names = (): Record<RowKey, [string, string]> => ({
  prices: [t("editors.historical_price_evidence"), t("editors.price_record")],
  payments: [t("editors.payment_ledger"), t("editors.payment_singular")],
});

type AnyRow = Save[RowKey][number];
type Options = readonly (readonly [string, string])[];

function rangeInputs(prefix: string, title: string, amount: Range) {
  return el(
    "fieldset",
    { class: "range" },
    el("legend", {}, title),
    el(
      "div",
      { class: "fields two" },
      field(t("editors.lower_amount"), valueInput(prefix + "Min", amount.min)),
      field(
        t("editors.upper_amount"),
        valueInput(prefix + "Max", amount.max ?? ""),
      ),
    ),
    el("small", {}, t("editors.enter_the_same_amount_twice_for_an")),
  );
}

export function editor(
  key: RowKey,
  model: Save,
  id: string | null,
  onSave: (row: unknown) => void,
  onCancel: () => void,
) {
  const row: RowFields = model[key].find((item) => item.id === id) ?? {};
  const form = el("form", {
    class: "editor",
    "aria-label": t("editors.edit", names()[key][1]),
  });
  const title = el(
    "h4",
    {},
    (id ? t("editors.edit_2") : t("editors.add")) + names()[key][1],
  );
  const message = el("p", { class: "error", role: "alert" });
  const recurring = el("div", { class: "fields two" });
  const body = el("div", { class: "editor-body" });
  const fieldInput = (
    label: string,
    name: string,
    value: string,
    type = "text",
    required = false,
  ) => recurring.append(field(label, valueInput(name, value, type, required)));
  const fieldSelect = (
    label: string,
    name: string,
    value: string,
    options: Options,
  ) => recurring.append(field(label, select(name, value, options)));
  const optionalDate = (fieldKey: string) =>
    String(row[fieldKey as keyof typeof row] ?? "");

  const denomination = model.annual.currency ?? "EUR";
  const bundled = isBundledCurrency(denomination);

  if (key === "prices") {
    const quoteUnit = bundled ? "EUR" : denomination;
    const priceKinds: [string, string][] = [
      ["gold", t("editors.gold_per_pure_gram", quoteUnit)],
      ["silver", t("editors.silver_per_pure_gram", quoteUnit)],
    ];
    if (bundled || row.kind === "usd") {
      priceKinds.push(["usd", t("editors.currency_usd_per_eur")]);
    }
    fieldSelect(t("editors.benchmark"), "kind", row.kind ?? "gold", priceKinds);
    fieldSelect(t("editors.evidence_type"), "basis", row.basis ?? "dated", [
      ["dated", t("editors.quote_for_one_date")],
      ["period", t("editors.range_verified_throughout_the_period")],
      [
        "monthly-average",
        t("editors.gold_or_silver_monthly_average_estimates_only"),
      ],
    ]);
    fieldInput(
      t("editors.price_source"),
      "source",
      row.source ?? "",
      "text",
      true,
    );
    fieldInput(
      t("editors.source_retrieval_date_optional"),
      "retrieved",
      optionalDate("retrieved"),
      "date",
    );
    fieldInput(
      t("editors.price_date_or_period_start"),
      "from",
      optionalDate("from") || model.period.from,
      "date",
      true,
    );
    fieldInput(
      t("editors.period_end_leave_blank_for_one_date"),
      "to",
      optionalDate("to") === optionalDate("from") ? "" : optionalDate("to"),
      "date",
    );
    body.append(
      rangeInputs(
        "range",
        t("editors.historical_price_or_conversion_rate"),
        row.value ?? unknownRange(),
      ),
    );
  } else {
    const units = [
      ...new Set([
        denomination,
        ...bundledCurrencies,
        ...(row.unit ? [row.unit] : []),
      ]),
    ];
    fieldSelect(t("editors.payment_type"), "kind", row.kind ?? "unallocated", [
      ["unallocated", t("editors.zakat_allocation_unknown")],
      ["zakat", t("editors.zakat_linked_to_due_date")],
      ["advance", t("editors.advance_zakat_linked_to_due_date")],
      ["charity", t("annual-ui.voluntary_charity")],
    ]);
    fieldSelect(
      t("editors.payment_unit"),
      "unit",
      row.unit ?? denomination,
      units.map((code) => [code, code]),
    );
    fieldInput(
      t("editors.earliest_payment_date_optional"),
      "from",
      optionalDate("from"),
      "date",
    );
    fieldInput(
      t("editors.latest_payment_date_optional"),
      "to",
      optionalDate("to"),
      "date",
    );
    fieldInput(
      t("editors.associated_due_date_if_linked"),
      "due",
      optionalDate("due"),
      "date",
    );
    body.append(
      rangeInputs(
        "range",
        t("editors.amount_paid"),
        row.value ?? unknownRange(),
      ),
      toggle(
        "confirmed",
        t("editors.confirmed_valid_zakat_for_this_obligation_including"),
        row.confirmed ?? false,
      ),
      toggle(
        "approximate",
        t("annual-ui.the_payment_amount_is_approximate"),
        row.approximate ?? false,
      ),
    );
  }

  form.append(title, recurring, body);
  if (key === "payments")
    form.append(
      field(
        t("editors.notes_optional"),
        valueInput("note", displayNote(row.note ?? "")),
      ),
    );
  form.append(
    message,
    el(
      "div",
      { class: "actions" },
      el(
        "button",
        { type: "submit", class: "primary" },
        t("editors.save", names()[key][1]),
      ),
      button(t("editors.cancel"), onCancel),
    ),
  );

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = formData(form);
    const get = (fieldKey: string) => String(data.get(fieldKey) ?? "").trim();
    const range = (prefix: string): Range => {
      const min = get(prefix + "Min") || "0";
      const max = get(prefix + "Max");
      return { min, max: max === "" ? null : max };
    };
    const newId = id ?? crypto.randomUUID();
    try {
      if (key === "prices") {
        if (
          get("basis") === "monthly-average" &&
          (get("kind") === "usd" ||
            get("from").slice(0, 7) !== (get("to") || get("from")).slice(0, 7))
        )
          throw new Error(t("editors.enter_gold_or_silver_average_for_dates"));
        onSave({
          id: newId,
          from: get("from"),
          to: get("to") || get("from"),
          kind: get("kind"),
          source: get("source"),
          basis: get("basis"),
          value: range("range"),
          retrieved: get("retrieved") || undefined,
        });
      } else {
        const from = get("from") || get("to") || undefined;
        const to = get("to") || get("from") || undefined;
        onSave({
          id: newId,
          note: get("note"),
          from,
          to,
          when:
            row.when?.from === from && row.when?.to === to
              ? row.when
              : undefined,
          due: get("due") || undefined,
          kind: get("kind"),
          unit: get("unit"),
          value: range("range"),
          confirmed: data.has("confirmed"),
          approximate: data.has("approximate") || undefined,
        });
      }
    } catch (error) {
      message.textContent = validationMessage(error);
    }
  });
  return form;
}

type Keys<T> = T extends unknown ? keyof T : never;
type Value<T, K> = T extends unknown
  ? K extends keyof T
    ? T[K]
    : never
  : never;
type RowFields = { [K in Keys<AnyRow>]?: Value<AnyRow, K> };

export function rowSummary(key: RowKey, row: AnyRow): [string, string] {
  const amount = row.value;
  const representation =
    amount.min === amount.max
      ? " · " + localDecimal(amount.min, true)
      : amount.max === null
        ? amount.min === "0"
          ? t("editors.amount_unknown")
          : t("editors.at_least", localDecimal(amount.min, true))
        : " · " +
          t(
            "common.range_to",
            localDecimal(amount.min, true),
            localDecimal(amount.max, true),
          );
  const date = row.from
    ? row.from === row.to
      ? localDateLabel(row.from)
      : t("common.date_to", localDateLabel(row.from), localDateLabel(row.to!))
    : t("editors.date_unknown");
  if (key === "prices" && "source" in row)
    return [
      (row.kind === "gold"
        ? t("app.gold")
        : row.kind === "silver"
          ? t("app.silver")
          : "USD/EUR") +
        " · " +
        date,
      row.source +
        representation +
        " · " +
        {
          dated: t("editors.basis_dated"),
          period: t("editors.basis_period"),
          "monthly-average": t("editors.basis_monthly_average"),
        }[row.basis],
    ];
  if (key === "payments" && "confirmed" in row)
    return [
      date + representation + " " + row.unit,
      [
        {
          charity: t("annual-ui.voluntary_charity"),
          advance: t("editors.advance_zakat_linked_to_due_date"),
          zakat: t("editors.zakat_linked_to_due_date"),
          unallocated: t("editors.zakat_allocation_unknown"),
        }[row.kind],
        row.due ? t("editors.due", row.due) : "",
        row.note ? displayNote(row.note) : "",
      ]
        .filter(Boolean)
        .join(" · "),
    ];
  return [date + representation, ""];
}
