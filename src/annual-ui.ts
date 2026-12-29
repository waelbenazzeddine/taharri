import { annualResults } from "./annual-report-ui";
import { button, el } from "./dom";
import { howItWorksStrip } from "./guide-ui";
import { t } from "./i18n";
import type { FxDataset, MetalDataset } from "./market";
import { paymentsStage } from "./payments-ui";
import { periodStage } from "./period-ui";
import { savingsStage } from "./savings-ui";
import type { Comparison } from "./scenarios";
import type { CalculationCurrency, Save } from "./schema";

export type AnnualViewModel = {
  model: Save;
  step: number;
  save: (
    model: Save,
    message: string,
    next?: number,
    nextEdit?: string,
  ) => void;
  go: (step: number) => void;
  openDate: (date: string) => void;
  openGuide: () => void;
  openMarket: () => void;
  guideOpen: boolean;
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

export function annualView(view: AnnualViewModel) {
  const section = el(
    "section",
    { class: "stage annual-stage" },
    ...(view.step === 0 && !view.model.annual.started && !view.guideOpen
      ? [howItWorksStrip(view.openGuide)]
      : []),
    el("h2", {}, headings()[view.step]),
  );
  if (view.step === 0) section.append(periodStage(view));
  if (view.step === 1) savingsStage(view, section);
  if (view.step === 2) paymentsStage(view, section);
  if (view.step === 3) annualResults(view, section);
  if (view.step > 0) {
    const step2Continue =
      view.step === 2
        ? button(
            t("annual-ui.review_estimate"),
            () => view.go(3),
            view.model.payments.length > 0 ? "primary" : "secondary",
          )
        : null;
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
          : step2Continue,
      ),
    );
  }
  return section;
}
