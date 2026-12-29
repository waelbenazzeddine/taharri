import { currencyLocked } from "./annual";
import { ordinal } from "./calendar";
import {
  getBundledAnnualExchange,
  getBundledMetals,
  getBundledUsd,
  marketMeta,
} from "./dataset-store";
import { button, el, field, link, select } from "./dom";
import { language, localDateLabel, localDecimal, t } from "./i18n";
import { localizedSource, type FxDataset, type MetalDataset } from "./market";
import {
  calculationCurrency,
  recentSavingsPolicy,
  type RowKey,
  type Save,
} from "./schema";
import { localDate, validationMessage } from "./storage";

const PINK_PAGE = "https://www.worldbank.org/en/research/commodity-markets";
const PINK_FILE =
  "https://thedocs.worldbank.org/en/doc/18675f1d1639c7a34d463f59263ba0a2-0050012025/related/CMO-Historical-Data-Monthly.xlsx";
const CBAR_PAGE = "https://cbar.az/currency/rates";

export type MarketContext = {
  model: () => Save;
  activeFx: () => FxDataset | undefined;
  annualFx: () => FxDataset | undefined;
  activeMetals: () => MetalDataset | undefined;
  epoch: () => number;
  importing: () => boolean;
  setImporting: (value: boolean) => void;
  setMetals: (value: MetalDataset | undefined) => void;
  setArchivedFx: (value: FxDataset) => void;
  setArchivedAnnualFx: (value: FxDataset) => void;
  update: (next: unknown) => void;
  feedback: (message: string, isError?: boolean) => void;
  render: (focus: boolean) => void;
  records: (key: RowKey, collapsed?: boolean) => HTMLElement;
};

let marketOpen: boolean | undefined;

export function marketFreshness(latest: string, fx?: FxDataset) {
  const today = localDate();
  const age = ordinal(today) - ordinal(latest);
  if (age <= 0) return t("app.the_latest_reference_date_is_available");
  if (age > 10)
    return t("app.recent_coverage_is_stale_historical_observations_remain");
  const weekday = new Date(today + "T00:00:00Z").getUTCDay();
  if (fx && (weekday === 0 || weekday === 6 || fx.closures.includes(today)))
    return t("app.today_is_market_closure_for_this_series");
  return age <= (fx ? 4 : 1)
    ? t("app.the_latest_release_may_still_be_pending")
    : t("app.recent_reference_dates_are_missing_from_this");
}

export function currencyControl(ctx: MarketContext) {
  const model = ctx.model();
  const current = model.annual.currency ?? "EUR";
  const currencyNames: Record<string, string> = {
    EUR: t("market-panel.currency_eur"),
    USD: t("market-panel.currency_usd"),
    GBP: t("market-panel.currency_gbp"),
    CAD: t("market-panel.currency_cad"),
    CHF: t("market-panel.currency_chf"),
  };
  const control = select(
    "currency",
    current,
    calculationCurrency.options.map((code) => [
      code,
      currencyNames[code] ?? code,
    ]),
  );
  control.disabled = currencyLocked(model);
  return el(
    "div",
    { class: "currency-field" },
    field(t("market-panel.calculation_currency"), control),
    control.disabled
      ? el(
          "small",
          {},
          t("market-panel.start_new_calculation_to_change_currency"),
        )
      : null,
    el(
      "details",
      { class: "inline-help" },
      el("summary", {}, t("market-panel.currency_coverage")),
      el("p", {}, t("market-panel.currency_coverage_explanation")),
      el(
        "ul",
        {},
        ...Object.entries({
          USD: ctx.activeFx()?.metadata ?? marketMeta.usd,
          ...marketMeta.currencies,
        }).map(([code, metadata]) =>
          el(
            "li",
            {},
            el("bdi", { dir: "ltr" }, code),
            " · ",
            t(
              "common.date_to",
              localDateLabel(metadata.first),
              localDateLabel(metadata.last),
            ),
          ),
        ),
      ),
      el("p", {}, t("market-panel.unsupported_currencies_note")),
    ),
  );
}

export function fxPicker(
  ctx: MarketContext,
  currency: "USD" | "GBP" | "CAD" | "CHF" = "USD",
) {
  const input = el("input", {
    type: "file",
    accept: ".json",
    "aria-label": t("app.load_original_ecb_snapshot"),
    class: "visually-hidden",
    tabindex: "-1",
    "aria-hidden": "true",
  });
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    if (!file || ctx.importing()) return;
    ctx.setImporting(true);
    const revision = ctx.epoch();
    try {
      const { readFxFile } = await import("./fx-files");
      const restored = await readFxFile(file, currency);
      if (revision !== ctx.epoch())
        throw new Error(
          t("app.the_session_changed_while_loading_the_snapshot"),
        );
      const model = ctx.model();
      if (
        restored.metadata.version !==
        (currency === "USD" ? model.dataset : model.annual.currencyDataset)
      )
        throw new Error(t("app.choose_the_exact_ecb_version_recorded_in"));
      if (currency === "USD") ctx.setArchivedFx(restored);
      else ctx.setArchivedAnnualFx(restored);
      ctx.update(model);
      ctx.feedback(t("app.original_ecb_snapshot_restored"));
    } catch (issue) {
      ctx.feedback(validationMessage(issue), true);
    } finally {
      ctx.setImporting(false);
      ctx.render(false);
    }
  });
  return el(
    "span",
    { class: "file-control" },
    button(t("app.load_original_ecb_snapshot"), () => input.click()),
    input,
  );
}

export function marketPanel(ctx: MarketContext) {
  const model = ctx.model();
  const active = ctx.activeMetals();
  const input = el("input", {
    type: "file",
    accept: ".xlsx,.xml,.json",
    multiple: "",
    class: "visually-hidden",
    tabindex: "-1",
    "aria-hidden": "true",
    "aria-label": t("app.load_metal_data"),
  });
  input.addEventListener("change", async () => {
    const revision = ctx.epoch();
    if (!input.files?.length || ctx.importing()) return;
    ctx.setImporting(true);
    try {
      const { loadMetalFiles } = await import("./metal-files");
      const loaded = await loadMetalFiles([...input.files]);
      if (ctx.epoch() !== revision)
        throw new Error(t("app.the_session_changed_while_loading_select_the"));
      ctx.update({ ...ctx.model(), metalDataset: loaded.version });
      ctx.setMetals(loaded);
      ctx.feedback(t("app.historical_metal_data_loaded"));
    } catch (issue) {
      ctx.feedback(validationMessage(issue), true);
    } finally {
      ctx.setImporting(false);
      ctx.render(false);
    }
  });
  const selection = select("annualNisab", model.policy.nisab, [
    ["lower", t("app.lower_of_gold_and_silver")],
    ["silver", t("app.silver")],
    ["gold", t("app.gold")],
  ]);
  selection.addEventListener("change", () => {
    const current = ctx.model();
    ctx.update({
      ...current,
      policy: { ...current.policy, nisab: selection.value },
    });
    ctx.render(false);
  });

  const recentControl = select(
    "recentSavingsPolicy",
    model.policy.recentSavings ?? "review",
    [
      ["review", t("annual.recent_policy_review")],
      ["mature-only", t("annual.recent_policy_mature_only")],
      ["include-in-hawl", t("annual.recent_policy_include_in_hawl")],
    ],
  );
  recentControl.addEventListener("change", () => {
    const current = ctx.model();
    ctx.update({
      ...current,
      policy: {
        ...current.policy,
        recentSavings: recentSavingsPolicy.parse(recentControl.value),
      },
    });
    ctx.render(false);
  });

  const currency = model.annual.currency ?? "EUR";
  const fxSeries =
    currency === "GBP" || currency === "CAD" || currency === "CHF"
      ? (ctx.annualFx() ?? getBundledAnnualExchange(currency))
      : (ctx.activeFx() ?? getBundledUsd());
  const fxMeta =
    fxSeries?.metadata ??
    (currency === "GBP" || currency === "CAD" || currency === "CHF"
      ? marketMeta.currencies[currency]
      : marketMeta.usd);
  const fxPair =
    currency === "GBP" || currency === "CAD" || currency === "CHF"
      ? `${currency}/EUR`
      : "USD/EUR";
  const bundledMetalsRef = getBundledMetals();

  const nisabLabel = {
    lower: t("app.lower_of_gold_and_silver"),
    silver: t("app.silver"),
    gold: t("app.gold"),
  }[model.policy.nisab];
  const openMarket =
    !active ||
    model.metalDataset !== marketMeta.metals.version ||
    model.policy.nisab !== "lower" ||
    (model.policy.recentSavings ?? "review") !== "review" ||
    model.prices.length > 0;

  const summary = el(
    "summary",
    {},
    t("app.nisab_and_market_summary", nisabLabel),
  );
  const panel = el(
    "details",
    {
      class: "record-section market-panel",
      ...((marketOpen ?? openMarket) ? { open: "" } : {}),
    },
    summary,
    el(
      "div",
      { class: "fields two" },
      field(t("app.monetary_nisab"), selection),
      field(t("annual.recent_policy_label"), recentControl),
    ),
    el("p", { class: "muted" }, t("annual.recent_policy_help")),
    active
      ? el(
          "p",
          { class: "muted" },
          t(
            "app.market_records_summary",
            localizedSource(active.source),
            active.frequency === "monthly"
              ? t("app.monthly_averages_for_estimates")
              : t("app.dated_reference_quotes"),
            localDateLabel(active.observations[0][0]),
            localDateLabel(active.observations.at(-1)![0]),
            language() === "en"
              ? active.observations.length.toLocaleString("en")
              : localDecimal(String(active.observations.length), true),
          ),
        )
      : el(
          "p",
          { class: "muted" },
          t("app.choose_market_dataset_for_automatic_nisab_or"),
        ),
    active && active === bundledMetalsRef
      ? el(
          "p",
          { class: "muted" },
          t(
            "app.retrieved",
            localDateLabel(marketMeta.metals.retrieved),
            marketFreshness(marketMeta.metals.last),
          ),
        )
      : null,
    el(
      "p",
      { class: "muted" },
      t(
        "app.ecb_pair_exchange_rates_latest_available_retrieved",
        fxPair,
        localDateLabel(fxMeta.last),
        localDateLabel(fxMeta.retrieved),
        marketFreshness(fxMeta.last, fxSeries),
      ),
    ),
    model.metalDataset !== marketMeta.metals.version
      ? button(t("app.use_bundled_daily_prices"), () => {
          ctx.update({
            ...ctx.model(),
            metalDataset: marketMeta.metals.version,
          });
          ctx.feedback(t("app.bundled_daily_metal_prices_are_active"));
          ctx.render(false);
        })
      : null,
    el(
      "details",
      {},
      el("summary", {}, t("app.other_price_sources")),
      el(
        "div",
        { class: "actions" },
        link(t("app.download_world_bank_monthly_prices"), PINK_FILE),
        button(t("app.load_metal_data"), () => input.click()),
        input,
        fxPicker(
          ctx,
          currency === "GBP" || currency === "CAD" || currency === "CHF"
            ? currency
            : "USD",
        ),
        model.metalDataset
          ? button(
              t("app.use_manual_quotes_only"),
              () => {
                ctx.update({ ...ctx.model(), metalDataset: undefined });
                ctx.feedback(t("app.manual_price_records_are_active"));
                ctx.render(false);
              },
              "text-button",
            )
          : null,
      ),
      link(
        t("app.public_dataset_refresh_history"),
        "https://github.com/waelbenazzeddine/taharri/actions/workflows/market-data.yml",
      ),
      el("p", {}, t("app.monthly_prices_are_estimates_for_the_month")),
      el(
        "p",
        {},
        link(
          t("app.national_bank_of_ukraine_open_data_and"),
          marketMeta.metals.catalog,
        ),
        " · ",
        link(t("app.world_bank_pink_sheet"), PINK_PAGE),
        " · ",
        link(t("app.central_bank_of_azerbaijan"), CBAR_PAGE),
      ),
    ),
    ctx.records("prices", true),
  );
  // Remember the user's choice across re-renders; summary clicks cover mouse and keyboard.
  summary.addEventListener("click", () => {
    marketOpen = !(panel as HTMLDetailsElement).open;
  });
  return panel;
}

export function resetMarketPanel() {
  marketOpen = undefined;
}
