import { currencyLocked } from "./annual";
import { ordinal } from "./calendar";
import { annualExchangeData, bundled, bundledMetals } from "./dataset";
import { button, el, field, link, select } from "./dom";
import { readFxFile } from "./fx-files";
import { language, localDateLabel, localDecimal, t, tr } from "./i18n";
import type { FxDataset, MetalDataset } from "./market";
import { CBAR_PAGE, loadMetalFiles, PINK_FILE, PINK_PAGE } from "./metal-files";
import { calculationCurrency, type RowKey, type Save } from "./schema";
import { localDate, validationMessage } from "./storage";

export type MarketContext = {
  model: () => Save;
  activeFx: () => FxDataset | undefined;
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
  const current = model.annual?.currency ?? "EUR";
  const control = select(
    "currency",
    current,
    calculationCurrency.options.map((code) => [code, code]),
  );
  control.disabled = currencyLocked(model);
  return el(
    "div",
    { class: "currency-field" },
    field(
      tr("Calculation currency", "Devise du calcul", "عملة الحساب"),
      control,
    ),
    control.disabled
      ? el(
          "small",
          {},
          tr(
            "Start a new calculation to change currency.",
            "Lancez un nouveau calcul pour changer de devise.",
            "ابدأ حسابًا جديدًا لتغيير العملة.",
          ),
        )
      : null,
    el(
      "details",
      { class: "inline-help" },
      el(
        "summary",
        {},
        tr("Currency coverage", "Couverture des devises", "تغطية العملات"),
      ),
      el(
        "p",
        {},
        tr(
          "EUR uses dated metal prices. Other supported currencies also need an ECB rate.",
          "L’EUR utilise les cours datés des métaux. Les autres devises prises en charge nécessitent aussi un taux de la BCE.",
          "يستخدم اليورو أسعار المعادن المؤرخة. وتحتاج العملات الأخرى المدعومة أيضًا إلى سعر صرف من البنك المركزي الأوروبي.",
        ),
      ),
      el(
        "ul",
        {},
        ...Object.entries({
          USD: ctx.activeFx() ?? bundled,
          ...annualExchangeData,
        }).map(([code, dataset]) =>
          el(
            "li",
            {},
            el("bdi", { dir: "ltr" }, code),
            " · ",
            localDateLabel(dataset.metadata.first),
            tr(" to ", " au ", " إلى "),
            localDateLabel(dataset.metadata.last),
          ),
        ),
      ),
      el(
        "p",
        {},
        tr(
          "SAR, AED and MAD have no validated bundled series.",
          "Aucune série intégrée validée pour le SAR, l’AED ou le MAD.",
          "لا تتوفّر سلاسل مضمّنة متحقَّق منها للريال السعودي أو الدرهم الإماراتي أو الدرهم المغربي.",
        ),
      ),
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
      const restored = await readFxFile(file, currency);
      if (revision !== ctx.epoch())
        throw new Error(
          t("app.the_session_changed_while_loading_the_snapshot"),
        );
      const model = ctx.model();
      if (
        restored.metadata.version !==
        (currency === "USD" ? model.dataset : model.annual?.currencyDataset)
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

export function marketPanel(ctx: MarketContext, ordinary = false) {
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
  const activeFx = ctx.activeFx() ?? bundled;
  return el(
    "section",
    { class: "record-section market-panel" },
    ordinary
      ? el("h3", {}, t("app.historical_nisab"))
      : el("h3", {}, t("app.metal_data")),
    ordinary ? field(t("app.monetary_nisab"), selection) : null,
    active
      ? el(
          "p",
          { class: "muted" },
          t(
            "app.market_records_summary",
            active.source,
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
    active === bundledMetals
      ? el(
          "p",
          { class: "muted" },
          t(
            "app.retrieved",
            localDateLabel(bundledMetals.metadata.retrieved),
            marketFreshness(bundledMetals.metadata.last),
          ),
        )
      : null,
    ordinary
      ? el(
          "p",
          { class: "muted" },
          t(
            "app.ecb_exchange_rates_latest_available_retrieved",
            localDateLabel(activeFx.metadata.last),
            localDateLabel(activeFx.metadata.retrieved),
            marketFreshness(activeFx.metadata.last, activeFx),
          ),
        )
      : null,
    model.metalDataset !== bundledMetals.version
      ? button(t("app.use_bundled_daily_prices"), () => {
          ctx.update({ ...ctx.model(), metalDataset: bundledMetals.version });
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
        fxPicker(ctx),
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
          bundledMetals.metadata.catalog,
        ),
        " · ",
        link(t("app.world_bank_pink_sheet"), PINK_PAGE),
        " · ",
        link(t("app.central_bank_of_azerbaijan"), CBAR_PAGE),
      ),
    ),
    ordinary ? ctx.records("prices", true) : null,
  );
}
