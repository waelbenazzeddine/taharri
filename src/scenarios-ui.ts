import { annualForm } from "./annual-input";
import { button, el, field, select } from "./dom";
import { isolate, localDateLabel, money, pluralText, t } from "./i18n";
import { COST_SCALE, displayAmount } from "./quantity";
import {
  centralChoices,
  defaultAssistance,
  methodNames,
} from "./reconstruction";
import { differences, type AnnualScenario, type Comparison } from "./scenarios";
import { isBundledCurrency } from "./currency";
import { methods, type Save, type ScenarioChoices } from "./schema";

type SaveAction = (model: Save, message: string, next?: number) => void;

const methodOptions = () =>
  methods.map((key) => [key, methodNames()[key]] as const);

const why = (text: string) => el("p", { class: "muted" }, text);

const formatAmount = (currency: string, amount: bigint) =>
  money(
    displayAmount(
      (amount < 0n ? -amount : amount) + COST_SCALE / 200n,
      COST_SCALE,
      2,
    ),
    currency,
  );

const status = (scenario: AnnualScenario, currency: string) =>
  scenario.report.total === undefined
    ? t("assistant-ui.unresolved")
    : formatAmount(currency, scenario.report.total) +
      (scenario.report.status === "partial"
        ? t("assistant-ui.partial_subtotal")
        : "");

export function comparisonPanel(
  model: Save,
  comparison: Comparison,
  save: SaveAction,
  openDate?: (date: string) => void,
  openMarket?: () => void,
) {
  const currency = model.annual?.currency ?? "EUR";
  const eur = (amount: bigint) => formatAmount(currency, amount);
  const { central, confirmed, lower, higher, custom, impacts, schedules } =
    comparison;
  const firstMissing = central.report.rows.find(
    (row) => row.missing === "balance",
  );
  const missingLocalValuation =
    !isBundledCurrency(currency) &&
    central.report.rows.some((row) => row.missing === "valuation");
  const section = el(
    "section",
    {
      class: "record-section annual-scenarios",
      "aria-label": t("assistant-ui.scenario_comparison"),
    },
    el("h3", {}, t("assistant-ui.compare_estimates")),
    why(t("assistant-ui.these_scenarios_use_the_same_calculation_policy")),
    missingLocalValuation && openMarket
      ? el(
          "div",
          { class: "callout quick-path" },
          el(
            "p",
            {},
            t("annual-ui.enter_local_metal_price_hint", isolate(currency)),
          ),
          button(
            t("annual-ui.enter_local_metal_price_cta", isolate(currency)),
            () => openMarket(),
            "secondary",
          ),
        )
      : firstMissing && schedules?.complete === 0
        ? el(
            "div",
            { class: "callout quick-path" },
            el(
              "p",
              {},
              t("annual-ui.fill_missing_balance_hint", firstMissing.date),
            ),
            openDate
              ? button(
                  t("annual-ui.fill_missing_balance_cta", firstMissing.date),
                  () => openDate(firstMissing.date),
                  "secondary",
                )
              : null,
          )
        : null,
    schedules
      ? why(
          pluralText(schedules.evaluated, {
            en: {
              one: "{0} start date evaluated",
              other: "{0} start dates evaluated",
            },
            fr: {
              one: "{0} date de départ évaluée",
              other: "{0} dates de départ évaluées",
            },
            ar: {
              one: "تاريخ بداية واحد مدروس",
              two: "تاريخا بداية مدروسان",
              other: "{0} من تواريخ البداية المدروسة",
            },
          }) +
            " · " +
            pluralText(schedules.complete, {
              en: {
                one: "{0} complete estimate",
                other: "{0} complete estimates",
              },
              fr: {
                one: "{0} estimation complète",
                other: "{0} estimations complètes",
              },
              ar: {
                one: "تقدير مكتمل واحد",
                two: "تقديران مكتملان",
                other: "{0} تقديرات مكتملة",
              },
            }) +
            " · " +
            t(
              "assistant-ui.scheduled_assessments_range",
              schedules.minCount,
              schedules.maxCount,
            ) +
            (schedules.exhaustive ? "" : t("assistant-ui.sampled_date_range")),
        )
      : null,
    schedules?.needsReview
      ? why(
          pluralText(schedules.needsReview, {
            en: {
              one: "{0} schedule requires review because it omits recorded obligations or confirmed links.",
              other:
                "{0} schedules require review because they omit recorded obligations or confirmed links.",
            },
            fr: {
              one: "{0} calendrier doit être vérifié, car il omet des échéances saisies ou des paiements confirmés.",
              other:
                "{0} calendriers doivent être vérifiés, car ils omettent des échéances saisies ou des paiements confirmés.",
            },
            ar: {
              one: "جدول واحد يحتاج إلى مراجعة لأنه لا يشمل استحقاقات مسجّلة أو مدفوعات مؤكّدة.",
              two: "جدولان يحتاجان إلى مراجعة لعدم شمولهما استحقاقات مسجّلة أو مدفوعات مؤكّدة.",
              other:
                "{0} من الجداول تحتاج إلى مراجعة لعدم شمولها استحقاقات مسجّلة أو مدفوعات مؤكّدة.",
            },
          }),
        )
      : null,
  );
  const groups = [
    [t("assistant-ui.confirmed_information"), confirmed],
    [t("assistant-ui.central_reconstruction"), central],
    [t("assistant-ui.lower_estimated_scenario"), lower],
    [t("assistant-ui.higher_estimated_scenario"), higher],
    [t("assistant-ui.custom_scenario"), custom],
  ] as const;
  const table = el(
    "table",
    { class: "scenario-table" },
    el(
      "thead",
      {},
      el(
        "tr",
        {},
        el("th", { scope: "col" }, t("assistant-ui.scenario")),
        el("th", { scope: "col" }, t("assistant-ui.outstanding")),
      ),
    ),
  );
  const body = el("tbody", {});
  for (const [label, scenario] of groups) {
    if (!scenario) continue;
    const detail = el(
      "details",
      {},
      el("summary", {}, label),
      el(
        "ul",
        {},
        ...[
          ...scenario.assumptions,
          ...scenario.possibleCredits.map((entry) =>
            t(
              "assistant-ui.possible_credit_for_assumes_payment_on_and",
              eur(entry.amount),
              entry.date,
              entry.paidOn,
            ),
          ),
          ...(scenario.report === central.report ? [] : scenario.report.issues),
        ].map((text) => el("li", {}, text)),
      ),
    );
    if (scenario !== central && scenario !== confirmed) {
      detail.append(
        why(
          t(
            "assistant-ui.scheduled_dates",
            scenario.label,
            scenario.report.rows.length,
          ),
        ),
      );
      const changes = differences(central, scenario);
      if (changes.length)
        detail.append(
          el(
            "ul",
            {},
            ...changes.map((change) =>
              el(
                "li",
                {},
                localDateLabel(change.date) +
                  " · " +
                  change.reason +
                  (change.change === undefined
                    ? ""
                    : " · " +
                      (change.change < 0n ? "−" : "+") +
                      eur(change.change)),
              ),
            ),
          ),
        );
    }
    body.append(
      el(
        "tr",
        scenario === central ? { class: "scenario-central" } : {},
        el("th", { scope: "row" }, detail),
        el("td", {}, status(scenario, currency)),
      ),
    );
  }
  table.append(body);
  section.append(table);
  if (higher && lower?.report.total !== higher.report.total)
    section.append(
      why(t("assistant-ui.optional_precaution_the_higher_scenario_is_one")),
    );
  if (impacts.length) {
    const ranking = el(
      "section",
      {
        class: "record-section",
        "aria-label": t("assistant-ui.sensitivity_analysis"),
      },
      el("h3", {}, t("assistant-ui.which_details_are_worth_checking")),
      why(t("assistant-ui.each_row_compares_evaluated_changes_from_the")),
    );
    ranking.append(
      el(
        "ol",
        { class: "sensitivity-list" },
        ...impacts.map((entry) =>
          el(
            "li",
            {},
            el(
              "strong",
              {},
              entry.label +
                " · " +
                (entry.impact === undefined
                  ? t("assistant-ui.impact_unresolved")
                  : t("assistant-ui.impact_difference", eur(entry.impact))),
            ),
            el("span", {}, entry.question),
            entry.evaluated
              ? el(
                  "small",
                  {},
                  t(
                    "assistant-ui.alternatives_evaluated",
                    entry.evaluated,
                    entry.exhaustive ? t("assistant-ui.across_all_dates") : "",
                  ),
                )
              : null,
          ),
        ),
      ),
    );
    section.append(ranking);
  }
  const help = model.annual!.assistance ?? defaultAssistance;
  const choices = help.custom ?? centralChoices;
  const dates = [
    ["early", t("assistant-ui.earlier")],
    ["central", t("assistant-ui.working_date")],
    ["late", t("assistant-ui.later")],
  ] as const;
  const amounts = [
    ["low", t("assistant-ui.lower")],
    ["central", t("assistant-ui.working_value")],
    ["high", t("assistant-ui.higher")],
  ] as const;
  section.append(
    el(
      "details",
      { class: "record-section", ...(custom ? { open: "" } : {}) },
      el("summary", {}, t("assistant-ui.choose_custom_assumptions")),
      annualForm(
        t("assistant-ui.custom_scenario_assumptions"),
        [
          el(
            "div",
            { class: "fields two" },
            field(
              t("assistant-ui.first_qualifying_date"),
              select("start", choices.start, dates),
            ),
            field(
              t("assistant-ui.dates_of_events_and_remembered_balances"),
              select("events", choices.events, dates),
            ),
            field(
              t("assistant-ui.drop_and_recovery_dates"),
              select("interruptions", choices.interruptions, dates),
            ),
            field(
              t("assistant-ui.wealth_and_event_amounts"),
              select("wealth", choices.wealth, amounts),
            ),
            field(
              t("assistant-ui.historical_nisab_range"),
              select("prices", choices.prices, amounts),
            ),
            field(
              t("assistant-ui.historical_valuation_basis"),
              select("valuation", choices.valuation ?? "regular", [
                ["regular", t("assistant-ui.prefer_dated_references")],
                ["monthly", t("assistant-ui.prefer_supplied_monthly_averages")],
              ]),
            ),
            field(
              t("assistant-ui.possible_payment_allocation"),
              select("payments", choices.payments, [
                ["recorded", t("assistant-ui.confirmed_links_only")],
                ["earliest", t("assistant-ui.earliest_compatible_assessment")],
                ["latest", t("assistant-ui.latest_compatible_assessment")],
              ]),
            ),
            field(
              t("assistant-ui.payment_amounts"),
              select("paymentAmount", choices.paymentAmount, amounts),
            ),
            field(
              t("assistant-ui.reconstruction_method"),
              select("method", choices.method ?? "", [
                ["", t("assistant-ui.use_selected_reconstruction_method")],
                ...methodOptions(),
              ]),
            ),
          ),
        ],
        t("assistant-ui.compare_custom_scenario"),
        (data) => {
          const nextCustom = Object.fromEntries(
            [...data.entries()].filter(([, value]) => value !== ""),
          ) as ScenarioChoices;
          save(
            {
              ...model,
              annual: {
                ...model.annual!,
                assistance: { ...help, custom: nextCustom },
              },
            },
            t("assistant-ui.custom_assumptions_saved"),
          );
        },
      ),
    ),
  );
  return section;
}
