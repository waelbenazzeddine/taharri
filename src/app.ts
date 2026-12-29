import { t } from "./i18n";
import "./style.css";
import "./taharri.css";
import blossom from "./assets/identity/blossom.svg?inline";
import {
  chooseLanguage,
  decimalInput,
  language,
  localDateLabel,
  localDecimal,
  setLanguage,
  tr,
  type Language,
} from "./i18n";
import { WorkerClient } from "./worker-client";
import { civil, ordinal } from "./calendar";
import { annualView } from "./annual-ui";
import { annualScope } from "./annual";
import { importPrices, importTransactions, parseCsv } from "./csv";
import {
  button,
  el,
  field,
  formData,
  link,
  select,
  toggle,
  valueInput,
} from "./dom";
import { editor, names, rowSummary } from "./editors";
import { annualExchangeData, bundled, bundledMetals } from "./dataset";
import type { Result } from "./engine";
import type { Comparison } from "./scenarios";
import type { FxDataset, MetalDataset } from "./market";
import {
  currencyControl as makeCurrencyControl,
  fxPicker as makeFxPicker,
  marketFreshness,
  marketPanel as makeMarketPanel,
  type MarketContext,
} from "./market-panel";
import { exampleSave } from "./example-case";
import { printResults } from "./results";
import { scholarlyNotice } from "./scholarly-notice";
import { saveSchema, type RowKey } from "./schema";
import { FILE_LIMIT, newSave, readSave, validationMessage } from "./storage";

const root = document.querySelector<HTMLElement>("#app")!;
document.head.append(
  el("link", { rel: "icon", type: "image/svg+xml", href: blossom }),
);
const defaultAnnual = {
  started: false,
  schedule: "estimate",
  rows: [],
  interruptions: [],
} as const;
const initialModel = () => ({
  ...newSave(),
  metalDataset: bundledMetals.version,
  annual: { ...defaultAnnual, rows: [], interruptions: [] },
});
let model = saveSchema.parse(initialModel());
let advanced = false;
let annualStep = 0;
let annualEdit: string | undefined;
let metals: MetalDataset | undefined;
let archivedFx: FxDataset | undefined;
let archivedAnnualFx: FxDataset | undefined;
const activeFx = () =>
  model.dataset === bundled.metadata.version
    ? bundled
    : archivedFx?.metadata.version === model.dataset
      ? archivedFx
      : undefined;
const activeMetals = () =>
  model.metalDataset === bundledMetals.version
    ? bundledMetals
    : metals?.version === model.metalDataset
      ? metals
      : undefined;
const annualFx = () => {
  const currency = model.annual?.currency;
  const version = model.annual?.currencyDataset;
  if (!currency || currency === "EUR" || currency === "USD") return undefined;
  const current = annualExchangeData[currency];
  return current.metadata.version === version
    ? current
    : archivedAnnualFx?.metadata.version === version
      ? archivedAnnualFx
      : undefined;
};
const currencyVersions = Object.fromEntries(
  Object.entries(annualExchangeData).map(([code, value]) => [
    code,
    value.metadata.version,
  ]),
);

let dirty = false;
const marketCtx: MarketContext = {
  model: () => model,
  activeFx,
  activeMetals,
  epoch: () => epoch,
  importing: () => importing,
  setImporting: (value) => {
    importing = value;
  },
  setMetals: (value) => {
    metals = value;
  },
  setArchivedFx: (value) => {
    archivedFx = value;
  },
  setArchivedAnnualFx: (value) => {
    archivedAnnualFx = value;
  },
  update,
  feedback,
  render,
  records,
};
const currencyControl = () => makeCurrencyControl(marketCtx);
const fxPicker = (currency: "USD" | "GBP" | "CAD" | "CHF" = "USD") =>
  makeFxPicker(marketCtx, currency);
const marketPanel = (ordinary = false) => makeMarketPanel(marketCtx, ordinary);

window.addEventListener("beforeunload", (event) => {
  if (!dirty) return;
  event.preventDefault();
  event.returnValue = "";
});
let step = 0;
let edit: { key: RowKey; id: string | null } | undefined;
let result: Result | undefined;
let comparison: Comparison | undefined;
let attemptedAnnual = -1;
let notice = "";
let error = false;
let importing = false;
const workerClient = new WorkerClient();
let epoch = 0;
let csv: string[][] | undefined;
let priceCsv: string[][] | undefined;
const recordPages: Partial<Record<RowKey, number>> = {};
const steps = () => [
  t("app.period_and_policy"),
  t("app.wealth_evidence"),
  t("app.payments_and_prices"),
  t("app.results"),
];
const theme = "missed-zakat-theme";

function readPreference(key: string) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storePreference(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* Optional preferences. */
  }
}

const languagePreference = "taharri-language";
function applyLanguage(next: Language) {
  setLanguage(next);
  document.documentElement.lang = next;
  document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
  document.title =
    "Taharri · " +
    tr(
      "Missed Zakat Calculator",
      "Calculateur de rattrapage de la zakat",
      "حاسبة الزكاة عن السنوات الماضية",
    );
}

function changeLanguage(next: Language) {
  if (next === language()) return;
  const controls = 'input:not([type="file"]), select, textarea';
  const assetIndexes = [
    ...root.querySelectorAll<HTMLElement>("main .asset-list > [data-index]"),
  ].map((asset) => Number(asset.dataset.index));
  const drafts = [
    ...root
      .querySelector("main")!
      .querySelectorAll<
        HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
      >(controls),
  ].map((control) => ({
    name: control.name,
    value:
      control instanceof HTMLInputElement && control.inputMode === "decimal"
        ? decimalInput(control.value)
        : control.value,
    checked: control instanceof HTMLInputElement && control.checked,
  }));
  const disclosed = [
    ...root.querySelectorAll<HTMLDetailsElement>("main details"),
  ].map((element) => element.open);
  const recalculate = advanced
    ? Boolean(result || workerClient.isBusy())
    : Boolean(comparison || workerClient.isBusy());
  if (recalculate) {
    workerClient.cancel();
    result = undefined;
    comparison = undefined;
  }
  applyLanguage(next);
  storePreference(languagePreference, next);
  feedback("");
  render(false);
  root
    .querySelector("main .asset-list")
    ?.dispatchEvent(
      new CustomEvent("restore-assets", { detail: assetIndexes }),
    );
  const elements = root
    .querySelector("main")!
    .querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >(controls);
  elements.forEach((element, index) => {
    const saved = drafts[index];
    if (!saved || saved.name !== element.name) return;
    const changed = element.value !== saved.value;
    element.value =
      element instanceof HTMLInputElement && element.inputMode === "decimal"
        ? localDecimal(saved.value)
        : saved.value;
    if (element instanceof HTMLInputElement && element.type === "checkbox")
      element.checked = saved.checked;
    if (changed && element instanceof HTMLSelectElement && element.form)
      element.dispatchEvent(new Event("change"));
  });
  root
    .querySelectorAll<HTMLDetailsElement>("main details")
    .forEach((element, index) => {
      if (index in disclosed) element.open = disclosed[index];
    });
  root
    .querySelector<HTMLElement>("#language-control")
    ?.focus({ preventScroll: true });
  if (recalculate && (advanced ? step === 3 : annualStep === 3))
    startCalculation(advanced ? "advanced" : "assisted", false);
}

let motionPaused = readPreference("taharri-motion") === "paused";
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
function syncMotion() {
  document.documentElement.toggleAttribute(
    "data-motion-paused",
    motionPaused || document.hidden,
  );
  const control = document.querySelector<HTMLButtonElement>("#motion-control");
  if (!control) return;
  control.disabled = reducedMotion.matches;
  const label = reducedMotion.matches
    ? t("app.reduced_motion_active")
    : motionPaused
      ? t("app.resume_motion")
      : t("app.pause_motion");
  control.setAttribute("aria-label", label);
  control.title = label;
  control.replaceChildren(
    headerIcon(motionPaused && !reducedMotion.matches ? "play" : "pause"),
  );
}

const iconPaths = {
  theme: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 0v18m0-16 7 11m-7-7 5 8",
  pause: "M9 5v14m6-14v14",
  play: "m8 5 11 7-11 7Z",
};
function headerIcon(name: keyof typeof iconPaths) {
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  const path = document.createElementNS(namespace, "path");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  path.setAttribute("d", iconPaths[name]);
  icon.append(path);
  return icon;
}

function iconLabel(control: HTMLButtonElement, label: string) {
  control.setAttribute("aria-label", label);
  control.title = label;
}
const mastObserver = new IntersectionObserver(([entry]) => {
  entry.target.toggleAttribute("data-in-view", entry.isIntersecting);
});
const scrollObserver = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const region = target.closest<HTMLElement>(".assessment-scroll");
    if (region)
      region.tabIndex = region.scrollWidth > region.clientWidth ? 0 : -1;
  }
});
reducedMotion.addEventListener("change", syncMotion);
document.addEventListener("visibilitychange", syncMotion);

function readTheme() {
  try {
    return localStorage.getItem(theme);
  } catch {
    return null;
  }
}

let dark =
  readTheme() === "dark" ||
  (readTheme() === null && matchMedia("(prefers-color-scheme: dark)").matches);
function setTheme() {
  document.documentElement.setAttribute("data-theme-switching", "");
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (meta) meta.content = dark ? "#191216" : "#fffaf7";
  void document.documentElement.offsetHeight;
  document.documentElement.removeAttribute("data-theme-switching");
  try {
    localStorage.setItem(theme, dark ? "dark" : "light");
  } catch {
    /* Local preferences are optional. */
  }
}

function update(next: unknown, markDirty = true) {
  model = saveSchema.parse(next);
  workerClient.cancel();
  result = undefined;
  comparison = undefined;
  if (markDirty) dirty = true;
  epoch++;
}

function feedback(message: string, isError = false) {
  notice = message;
  error = isError;
}

function navigate(position: number) {
  step = position;
  edit = undefined;
  feedback("");
  render(true);
}

function download() {
  const blob = new Blob([JSON.stringify(model, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = el("a", {
    href: url,
    download: "zakat-" + model.period.to + ".json",
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  dirty = false;
  feedback(t("app.save_exported_store_it_privately_because_it"));
  render(false);
}

async function openFile(
  input: HTMLInputElement,
  kind: "json" | "csv" | "prices",
) {
  const file = input.files?.[0];
  if (!file || importing) return;
  importing = true;
  const revision = epoch;
  try {
    if (file.size > FILE_LIMIT)
      throw new Error(t("app.file_must_be_smaller_than_mb"));
    const text = await file.text();
    if (revision !== epoch)
      throw new Error(t("app.the_session_changed_while_the_file_was"));
    if (kind === "json") {
      update(readSave(text), false);
      dirty = false;
      advanced = !model.annual;
      annualStep = model.annual?.started ? 1 : 0;
      annualEdit = undefined;
      step = 0;
      csv = undefined;
      priceCsv = undefined;
      edit = undefined;
      feedback(t("app.save_imported_review_the_evidence_and_policy"));
    } else if (kind === "csv") {
      csv = parseCsv(text);
      feedback(t("app.csv_loaded_map_the_columns_and_confirm"));
    } else {
      priceCsv = parseCsv(text);
      feedback(t("app.price_csv_loaded_enter_its_source_to"));
    }
  } catch (issue) {
    feedback(validationMessage(issue), true);
  } finally {
    importing = false;
    render(false);
  }
}

function filePicker(kind: "json" | "csv" | "prices", label: string) {
  const input = el("input", {
    type: "file",
    accept: kind === "json" ? ".json,application/json" : ".csv,text/csv",
    class: "visually-hidden",
    tabindex: "-1",
    "aria-hidden": "true",
    "aria-label": label,
  });
  input.addEventListener("change", () => {
    void openFile(input, kind);
  });
  return el(
    "span",
    { class: "file-control" },
    button(label, () => input.click()),
    input,
  );
}

function todayIcon() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const circle = document.createElementNS(ns, "circle");
  circle.setAttribute("cx", "12");
  circle.setAttribute("cy", "12");
  circle.setAttribute("r", "3.5");
  const rays = document.createElementNS(ns, "path");
  rays.setAttribute(
    "d",
    "M12 2.5v3m0 13v3m9.5-9.5h-3m-13 0h-3m16.2-6.7-2 2m-9.4 9.4-2 2m13.4 0-2-2M7.3 7.3l-2-2",
  );
  svg.append(circle, rays);
  return svg;
}

function saveActionControls() {
  return el(
    "div",
    { class: "actions save-actions" },
    filePicker("json", t("app.import_save")),
    button(t("app.export_save"), download),
    el(
      "div",
      { class: "mode-control" },
      button(
        advanced ? t("app.use_annual_estimate") : t("app.advanced_calculation"),
        () => {
          if (
            !advanced &&
            model.annual?.currency &&
            model.annual.currency !== "EUR"
          ) {
            feedback(
              tr(
                "Advanced calculation uses EUR and physical-metal pools. Export this calculation before starting a separate session.",
                "Le calcul avancé utilise des patrimoines en EUR et en métaux physiques. Exportez ce calcul avant de lancer une session séparée.",
                "يستخدم الحساب المتقدّم أموالًا باليورو ومعادن مادية. صدّر هذا الحساب قبل بدء جلسة منفصلة.",
              ),
              true,
            );
            render(false);
            return;
          }
          advanced = !advanced;
          if (!advanced && !model.annual)
            update({
              ...model,
              metalDataset: model.metalDataset ?? bundledMetals.version,
              annual: { ...defaultAnnual, rows: [], interruptions: [] },
            });
          edit = undefined;
          annualEdit = undefined;
          feedback("");
          render(true);
        },
        "text-button",
      ),
    ),
  );
}

function render(focus: boolean) {
  const isHome = !advanced && annualStep === 0;
  if (!root.querySelector(".atmosphere")) {
    const petals = el("div", { class: "petals", "aria-hidden": "true" });
    for (let i = 0; i < 10; i++) petals.append(el("i"));
    root.append(
      el(
        "a",
        { class: "visually-hidden skip-link", href: "#main-content" },
        tr("Skip to calculator", "Aller au calculateur", "تخطَّ إلى الحاسبة"),
      ),
      el("div", { class: "atmosphere", "aria-hidden": "true" }),
      petals,
    );
  }
  const skip = root.querySelector(".skip-link");
  if (skip)
    skip.textContent = tr(
      "Skip to calculator",
      "Aller au calculateur",
      "تخطَّ إلى الحاسبة",
    );

  const oldTop = root.querySelector<HTMLElement>(".masthead");
  const modeKey = `${language()}:${isHome ? "home" : "inner"}:${advanced ? "adv" : "ann"}`;
  if (!oldTop || oldTop.dataset.mode !== modeKey) {
    const localeControl = select("language", language(), [
      ["en", "English"],
      ["fr", "Français"],
      ["ar", "العربية"],
    ]);
    localeControl.id = "language-control";
    localeControl.setAttribute("aria-label", tr("Language", "Langue", "اللغة"));
    localeControl.dir = "auto";
    [...localeControl.options].forEach((option) => {
      option.lang = option.value;
    });
    localeControl.addEventListener("change", () =>
      changeLanguage(localeControl.value as Language),
    );
    const brandName = tr(t("app.taharri"), t("app.taharri"), "تحرّي");
    const themeBtn = button(
      dark ? t("app.light_theme") : t("app.dark_theme"),
      () => {
        dark = !dark;
        setTheme();
        const control = root.querySelector<HTMLButtonElement>("#theme-control");
        if (control)
          iconLabel(control, dark ? t("app.light_theme") : t("app.dark_theme"));
        root
          .querySelectorAll(".timeline")
          .forEach((chart) => chart.dispatchEvent(new Event("theme-change")));
      },
      "text-button",
    );
    themeBtn.id = "theme-control";
    iconLabel(themeBtn, dark ? t("app.light_theme") : t("app.dark_theme"));
    themeBtn.replaceChildren(headerIcon("theme"));

    const motionBtn = button(
      t("app.pause_motion"),
      () => {
        motionPaused = !motionPaused;
        storePreference("taharri-motion", motionPaused ? "paused" : "playing");
        syncMotion();
      },
      "text-button",
    );
    motionBtn.id = "motion-control";

    const utilityBar = el(
      "div",
      { class: "shell utility-bar" },
      !isHome
        ? el(
            "div",
            { class: "brand-compact" },
            el("img", {
              class: "identity",
              src: blossom,
              width: "30",
              height: "30",
              alt: brandName,
            }),
            el("span", { class: "brand-compact-name" }, brandName),
          )
        : null,
      el(
        "div",
        { class: "actions top-actions" },
        localeControl,
        themeBtn,
        motionBtn,
      ),
    );

    const examplePill = el(
      "button",
      { type: "button", class: "reroll" },
      el("img", { src: blossom, alt: "", width: "19", height: "19" }),
      el("span", {}, t("app.load_example")),
    );
    examplePill.addEventListener("click", loadExample);

    const headerBody = isHome
      ? [
          el(
            "div",
            { class: "hero" },
            el(
              "div",
              { class: "hero-inner" },
              el("img", {
                class: "identity hero-blossom",
                src: blossom,
                width: "70",
                height: "70",
                alt: brandName,
              }),
              el("h1", { class: "hero-wordmark" }, brandName),
            ),
          ),
          el(
            "section",
            { class: "daily-section shell" },
            el(
              "div",
              { class: "daily-card" },
              el("div", { class: "daily-bough", "aria-hidden": "true" }),
              el(
                "div",
                { class: "daily-header" },
                el(
                  "span",
                  { class: "today-mark", "aria-hidden": "true" },
                  todayIcon(),
                ),
                el(
                  "h2",
                  { class: "daily-kicker" },
                  t("app.missed_zakat_calculator"),
                ),
              ),
              el(
                "div",
                { class: "daily-content" },
                el("p", { class: "daily-quote" }, t("app.hero_quote")),
                saveActionControls(),
              ),
              examplePill,
            ),
          ),
        ]
      : [
          el(
            "div",
            { class: "shell interior-heading" },
            el("h1", {}, t("app.missed_zakat_calculator")),
            saveActionControls(),
          ),
        ];

    const top = el(
      "header",
      {
        class: "masthead",
        "data-language": language(),
        "data-mode": modeKey,
      },
      utilityBar,
      ...headerBody,
    );
    if (oldTop) {
      mastObserver.unobserve(oldTop);
      oldTop.replaceWith(top);
    } else root.append(top);
    mastObserver.observe(top);
    syncMotion();
  }

  const navList = el("div", { class: "steps category-list" });
  const visibleSteps = advanced
    ? steps()
    : [t("app.period"), t("app.savings"), t("app.payments"), t("app.estimate")];
  visibleSteps.forEach((name, i) => {
    const active = i === (advanced ? step : annualStep);
    const item = el(
      "button",
      {
        type: "button",
        class: active ? "step category active" : "step category",
        ...(active ? { "aria-current": "step" } : {}),
      },
      el(
        "span",
        { class: "step-number", "aria-hidden": "true" },
        localDecimal(String(i + 1)),
      ),
      el("span", {}, name),
    );
    item.addEventListener("click", () =>
      advanced ? navigate(i) : goAnnual(i),
    );
    navList.append(item);
  });
  const nav = el(
    "nav",
    {
      "aria-label": t("app.calculator_steps"),
      class: "category-bar",
    },
    el(
      "div",
      { class: "shell category-shell" },
      el("div", { class: "category-scroll" }, navList),
    ),
  );
  const main = el("main", {
    class: "shell",
    id: "main-content",
    tabindex: "-1",
  });
  const body = el("div", { class: "workspace" });
  const content = el("div", { class: "workspace-content" });
  const feedbackNode = el(
    "p",
    {
      class: error ? "notice error" : "notice",
      role: error ? "alert" : "status",
    },
    notice,
  );
  if (!notice) feedbackNode.hidden = true;
  body.append(scholarlyNotice(), feedbackNode);
  if (!activeFx()) {
    body.append(
      el(
        "aside",
        { class: "callout" },
        el("h3", {}, t("app.original_exchange_rate_snapshot_unavailable")),
        el("p", {}, t("app.load_the_original_exchange_rate_snapshot_to")),
        fxPicker(),
        button(t("app.use_bundled_snapshot"), () => {
          update({ ...model, dataset: bundled.metadata.version });
          feedback(t("app.market_snapshot_updated_for_the_next_calculation"));
          render(false);
        }),
      ),
    );
  }
  const currency = model.annual?.currency;
  if (
    !advanced &&
    currency &&
    currency !== "EUR" &&
    currency !== "USD" &&
    !annualFx()
  ) {
    body.append(
      el(
        "aside",
        { class: "callout" },
        el(
          "h3",
          {},
          tr(
            "Saved currency data unavailable",
            "Taux de change enregistrés indisponibles",
            "أسعار الصرف المحفوظة غير متاحة",
          ),
        ),
        fxPicker(currency),
        button(t("app.use_bundled_snapshot"), () => {
          update({
            ...model,
            annual: {
              ...model.annual!,
              currencyDataset: currencyVersions[currency],
            },
          });
          render(false);
        }),
      ),
    );
  }
  if (model.migrationNotes.length) {
    body.append(
      el(
        "aside",
        { class: "callout" },
        el("h3", {}, t("app.review_legacy_save")),
        el(
          "ul",
          {},
          ...model.migrationNotes.map((entry) => el("li", {}, entry)),
        ),
      ),
    );
  }
  if (
    model.metalDataset &&
    !activeMetals() &&
    (advanced ? step : annualStep) !== 2
  )
    body.append(
      el(
        "aside",
        { class: "callout" },
        el("h3", {}, t("app.saved_metal_data_unavailable")),
        el("p", {}, t("app.load_the_same_market_file_to_reproduce")),
        marketPanel(),
      ),
    );
  if (advanced) {
    if (step === 0) content.append(period());
    if (step === 1) content.append(wealth());
    if (step === 2) content.append(paymentsAndPrices());
    if (step === 3) content.append(results());
  } else {
    content.append(
      annualView({
        model: annualScope(model),
        step: annualStep,
        editDate: annualEdit,
        go: goAnnual,
        edit(date) {
          annualEdit = date;
          render(false);
          document
            .querySelector<HTMLElement>(".annual-row .editor select")
            ?.focus();
        },
        save(next, message, position) {
          update(
            model.annual?.reviewPeriod && next.annual
              ? {
                  ...next,
                  period: model.period,
                  annual: { ...next.annual, reviewPeriod: next.period },
                }
              : next,
          );
          annualEdit = undefined;
          if (position !== undefined) annualStep = position;
          feedback(message);
          render(position !== undefined);
        },
        prices: annualStep === 2 ? marketPanel(true) : el("div", {}),
        detailedPayments:
          annualStep === 2 ? records("payments", true) : el("div", {}),
        metals: activeMetals(),
        fx: activeFx() ?? bundled,
        exchange: annualFx(),
        currencyVersions,
        currencyControl: annualStep === 0 ? currencyControl() : null,
        comparison,
        comparing: Boolean(
          model.annual?.started &&
          annualStep === 3 &&
          !comparison &&
          (attemptedAnnual !== epoch || workerClient.isBusy()),
        ),
        comparisonFailed: Boolean(
          model.annual?.started &&
          annualStep === 3 &&
          !comparison &&
          attemptedAnnual === epoch &&
          !workerClient.isBusy(),
        ),
        retryComparison: () => startCalculation("assisted"),
        onLoadExample: loadExample,
      }),
    );
    if (
      annualStep === 3 &&
      model.annual?.started &&
      !comparison &&
      !workerClient.isBusy() &&
      attemptedAnnual !== epoch
    ) {
      const current = epoch;
      queueMicrotask(() => {
        if (
          !advanced &&
          annualStep === 3 &&
          current === epoch &&
          !workerClient.isBusy() &&
          attemptedAnnual !== epoch
        )
          startCalculation("assisted");
      });
    }
  }
  const review = annualScope(model);
  const context =
    !advanced && model.annual?.started && annualStep !== 0
      ? el(
          "aside",
          { class: "review-context" },
          el("h2", {}, t("app.review_period")),
          el(
            "dl",
            {},
            el(
              "dt",
              {},
              tr("Calculation currency", "Devise du calcul", "عملة الحساب"),
            ),
            el(
              "dd",
              {},
              el("bdi", { dir: "ltr" }, review.annual?.currency ?? "EUR"),
            ),
            el("dt", {}, t("app.working_first_date")),
            el("dd", {}, el("bdi", {}, localDateLabel(review.period.from))),
            el("dt", {}, t("app.review_through")),
            el("dd", {}, el("bdi", {}, localDateLabel(review.period.to))),
            el("dt", {}, t("app.monetary_nisab")),
            el(
              "dd",
              {},
              {
                lower: t("app.lower_of_gold_and_silver"),
                gold: t("app.gold"),
                silver: t("app.silver"),
              }[review.policy.nisab],
            ),
          ),
        )
      : null;
  body.append(
    el(
      "div",
      { class: context ? "workgrid has-context" : "workgrid" },
      content,
      context,
    ),
  );
  const footer = el(
    "footer",
    { class: "shell foot" },
    el(
      "div",
      { class: "foot-row" },
      el(
        "nav",
        { class: "links", "aria-label": t("app.resources") },
        link(
          t("app.methodology"),
          "https://github.com/waelbenazzeddine/taharri/blob/main/docs/FIQH.md",
        ),
        link(
          t("app.financial_sources"),
          "https://github.com/waelbenazzeddine/taharri/blob/main/data/SOURCES.md",
        ),
        link(t("app.github"), "https://github.com/waelbenazzeddine/taharri"),
      ),
      button(
        t("app.clear_session"),
        () => {
          if (
            !window.confirm(
              t("app.clear_all_information_in_this_session_exported"),
            )
          )
            return;
          update(initialModel(), false);
          dirty = false;
          advanced = false;
          annualStep = 0;
          annualEdit = undefined;
          metals = undefined;
          step = 0;
          edit = undefined;
          csv = undefined;
          priceCsv = undefined;
          feedback(t("app.session_cleared"));
          render(true);
        },
        "text-button",
      ),
    ),
    el("img", {
      class: "foot-blossom",
      src: blossom,
      alt: "",
      width: "29",
      height: "29",
    }),
  );
  main.append(body);
  const previousNav = root.querySelector("nav.category-bar");
  const previous = root.querySelector("main");
  if (previous) {
    previous
      .querySelectorAll(".assessment-scroll, .assessment-table")
      .forEach((item) => scrollObserver.unobserve(item));
    previousNav?.replaceWith(nav);
    previous.replaceWith(main);
    root.querySelector("footer")?.replaceWith(footer);
  } else root.append(nav, main, footer);
  main
    .querySelectorAll(".assessment-scroll, .assessment-table")
    .forEach((item) => scrollObserver.observe(item));
  if (focus) {
    const heading = content.querySelector<HTMLElement>("h2");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
    if (window.scrollY > nav.offsetTop) nav.scrollIntoView({ block: "start" });
  }
}

function goAnnual(position: number) {
  annualStep = position;
  annualEdit = undefined;
  edit = undefined;
  feedback("");
  render(true);
}

function loadExample() {
  update(exampleSave(), false);
  dirty = false;
  advanced = false;
  annualStep = 3;
  annualEdit = undefined;
  edit = undefined;
  feedback(t("app.example_loaded"));
  render(true);
}

function start(title: string, description: string) {
  return el(
    "section",
    { class: "stage" },
    el("h2", {}, title),
    el("p", { class: "intro" }, description),
  );
}

function actions(next: number, label: string) {
  return el(
    "div",
    { class: "actions continuation" },
    step > 0 ? button(t("app.back"), () => navigate(step - 1)) : null,
    button(label, () => navigate(next), "primary"),
  );
}

function period() {
  const section = start(
    t("app.set_your_calculation_period"),
    t("app.choose_the_historical_dates_and_the_policy"),
  );
  const form = el("form", {
    class: "settings",
    "aria-label": t("app.calculation_settings"),
  });
  const warnings = el("p", { role: "alert", class: "error" });
  const { policy } = model;
  const shift =
    policy.offsets.length > 1 ? "alternatives" : String(policy.offsets[0]);
  const advanced = el(
    "details",
    {},
    el("summary", {}, t("app.calendar_debt_and_continuity_assumptions")),
    el(
      "div",
      { class: "fields two" },
      field(
        t("app.within_day_hawl_interruptions"),
        select("basis", policy.basis, [
          ["conservative", t("app.allow_gaps_in_unconfirmed_continuity")],
          ["daily", t("app.assume_end_of_day_continuity")],
        ]),
      ),
      field(
        t("app.tabular_hijri_convention"),
        select("offset", shift, [
          ["0", t("app.civil_tabular")],
          ["-2", t("app.civil_tabular_days")],
          ["-1", t("app.civil_tabular_day")],
          ["1", t("app.civil_tabular_day_2")],
          ["2", t("app.civil_tabular_days_2")],
          ["alternatives", t("app.compare_tabular_offsets_to")],
        ]),
      ),
      field(
        t("app.usd_exchange_rate_convention"),
        select("fx", policy.fx, [
          ["exact", t("app.use_the_dated_ecb_observation")],
          [
            "closure-reference",
            t("app.allow_recent_reference_on_documented_closures"),
          ],
        ]),
      ),
    ),
    el(
      "p",
      { class: "muted" },
      t("app.the_calculation_uses_one_lunar_year_and"),
    ),
    toggle(
      "independent",
      t("app.have_confirmed_that_any_separate_wealth_pools"),
      policy.independent,
    ),
  );
  form.append(
    el(
      "div",
      { class: "fields three" },
      field(
        t("app.first_date"),
        valueInput("first", model.period.from, "date", true),
      ),
      field(
        t("app.reference_date"),
        valueInput("last", model.period.to, "date", true),
      ),
      field(
        t("app.monetary_nisab"),
        select("nisab", model.policy.nisab, [
          ["lower", t("app.lower_of_gold_and_silver")],
          ["gold", t("app.gold_pure")],
          ["silver", t("app.silver_pure")],
        ]),
      ),
    ),
    el(
      "p",
      { class: "context" },
      t("app.gold_and_silver_bullion_can_be_tracked"),
    ),
    advanced,
    warnings,
    el(
      "div",
      { class: "actions continuation" },
      el(
        "button",
        { type: "submit", class: "primary" },
        t("app.save_and_continue"),
      ),
    ),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = formData(form);
    const get = (key: string) => String(data.get(key));
    try {
      update({
        ...model,
        annual: model.annual?.started
          ? {
              ...model.annual,
              reviewPeriod: model.annual.reviewPeriod ?? model.period,
            }
          : model.annual,
        period: { from: get("first"), to: get("last") },
        policy: {
          ...policy,
          nisab: get("nisab"),
          basis: get("basis"),
          offsets:
            get("offset") === "alternatives"
              ? [-2, -1, 0, 1, 2]
              : [Number(get("offset"))],
          fx: get("fx"),
          independent: data.has("independent"),
        },
      });
      navigate(1);
    } catch (issue) {
      warnings.textContent = validationMessage(issue);
    }
  });
  section.append(
    form,
    records("pools"),
    el(
      "aside",
      { class: "callout" },
      el("h3", {}, t("app.policy_sources")),
      el("p", {}, t("app.the_lower_threshold_ruling_and_gold_and")),
      el(
        "div",
        { class: "links" },
        link(
          t("app.ibn_baz_on_monetary_nisab"),
          "https://binbaz.org.sa/fatwas/5774/%D9%85%D9%82%D8%AF%D8%A7%D8%B1-%D9%86%D8%B5%D8%A7%D8%A8-%D8%A7%D9%84%D8%B9%D9%85%D9%84%D8%A9-%D8%A7%D9%84%D9%88%D8%B1%D9%82%D9%8A%D8%A9",
        ),
        link(
          t("app.islamweb_on_the_threshold_conventions"),
          "https://www.islamweb.net/en/fatwa/86321/",
        ),
        link(
          t("app.us_naval_observatory_calendar"),
          "https://aa.usno.navy.mil/data/islamic_observances",
        ),
      ),
    ),
  );
  return section;
}

function records(key: RowKey, collapsed = false) {
  const [title, singular] = names()[key];
  const items = model[key];
  const body = el("div", { class: "records-body" });
  if (!items.length)
    body.append(
      el(
        "p",
        { class: "empty" },
        t("app.no_records_entered", title.toLowerCase()),
      ),
    );
  else {
    const pageSize = 25;
    const page = Math.min(
      recordPages[key] ?? 0,
      Math.ceil(items.length / pageSize) - 1,
    );
    const visible = items.slice(page * pageSize, (page + 1) * pageSize);
    body.append(
      el(
        "ul",
        { class: "records" },
        ...visible.map((row) => {
          const [title, detail] = rowSummary(key, row, model);
          const modify = button(
            t("app.edit"),
            () => {
              edit = { key, id: row.id };
              render(false);
              document
                .querySelector<HTMLElement>(".editor input, .editor select")
                ?.focus();
            },
            "text-button",
          );
          modify.setAttribute("aria-label", t("app.edit_2", singular, title));
          const remove = button(
            t("app.delete"),
            () => {
              try {
                update({
                  ...model,
                  [key]: items.filter((item) => item.id !== row.id),
                });
                edit = undefined;
                feedback(t("app.record_deleted"));
              } catch (issue) {
                feedback(validationMessage(issue), true);
              }
              render(false);
            },
            "text-button",
          );
          remove.setAttribute("aria-label", t("app.delete_2", singular, title));
          return el(
            "li",
            {},
            el(
              "div",
              {},
              el("strong", {}, title),
              detail ? el("small", {}, detail) : null,
            ),
            el("div", { class: "actions" }, modify, remove),
          );
        }),
      ),
    );
    if (visible.length < items.length) {
      const previous = button(t("app.previous_records"), () => {
        recordPages[key] = page - 1;
        render(false);
      });
      const next = button(t("app.more_records"), () => {
        recordPages[key] = page + 1;
        render(false);
      });
      previous.disabled = page === 0;
      next.disabled = (page + 1) * pageSize >= items.length;
      body.append(
        el(
          "div",
          { class: "actions paging" },
          previous,
          el(
            "span",
            { class: "muted" },
            t(
              "app.paging_range",
              page * pageSize + 1,
              Math.min((page + 1) * pageSize, items.length),
              items.length,
            ),
          ),
          next,
        ),
      );
    }
  }
  if (edit?.key === key) {
    const record = edit;
    body.append(
      editor(
        key,
        model,
        record.id,
        (row) => {
          const rows = record.id
            ? items.map((item) => (item.id === record.id ? row : item))
            : [...items, row];
          update({ ...model, [key]: rows });
          edit = undefined;
          feedback(t("app.saved", singular));
          render(false);
        },
        () => {
          edit = undefined;
          render(false);
        },
      ),
    );
  } else {
    body.append(
      button(t("app.add", singular), () => {
        edit = { key, id: null };
        render(false);
        document
          .querySelector<HTMLElement>(".editor input, .editor select")
          ?.focus();
      }),
    );
  }
  if (!collapsed)
    return el(
      "section",
      { class: "record-section" },
      el("h3", {}, title),
      body,
    );
  const container = el(
    "details",
    { class: "record-section" },
    el("summary", {}, title + (items.length ? " (" + items.length + ")" : "")),
    body,
  );
  container.open = edit?.key === key || items.length > 0;
  return container;
}

function wealth() {
  const section = start(
    t("app.record_what_you_know"),
    t("app.add_dated_amounts_and_use_period_limit"),
  );
  section.append(
    records("observations"),
    records("constraints"),
    records("continuity", true),
    records("events", true),
    records("flows", true),
    csvPanel(),
    actions(2, t("app.continue_to_payments_and_prices")),
  );
  return section;
}

function csvPanel() {
  const panel = el(
    "details",
    { class: "record-section" },
    el("summary", {}, t("app.import_transaction_csv")),
  );
  panel.append(
    el(
      "p",
      { class: "muted" },
      t("app.use_comma_separated_rows_with_iso_dates"),
    ),
    filePicker("csv", t("app.load_transaction_csv")),
  );
  if (!csv) return panel;
  panel.open = true;
  const rows = csv;
  const choices = [
    ["", t("app.choose_column")],
    ...rows[0].map((entry) => [entry, entry]),
  ] as [string, string][];
  const form = el(
    "form",
    { class: "editor" },
    el("h4", {}, t("app.column_mapping")),
    el(
      "div",
      { class: "fields three" },
      field(t("app.date_column"), select("date", "", choices)),
      field(t("app.signed_amount_column"), select("amount", "", choices)),
      field(t("app.category_column"), select("category", "", choices)),
      field(
        t("app.eur_wealth_pool"),
        select(
          "pool",
          model.pools[0].id,
          model.pools
            .filter((p) => p.unit === "EUR")
            .map((p) => [p.id, p.name]),
        ),
      ),
      field(
        t("app.first_transaction_date"),
        valueInput("from", civil(ordinal(model.period.from) + 1), "date", true),
      ),
      field(
        t("app.last_transaction_date"),
        valueInput("to", model.period.to, "date", true),
      ),
      field(
        t("app.aggregate_opening_wealth_at_previous_close"),
        valueInput("opening", "", "text", true),
      ),
    ),
    toggle("coverage", t("app.these_records_cover_all_net_changes_in"), false),
  );
  const message = el("p", { role: "alert", class: "error" });
  form.append(
    message,
    el(
      "button",
      { type: "submit", class: "primary" },
      t("app.import_movements"),
    ),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = formData(form);
    const get = (key: string) => String(data.get(key));
    try {
      if (!data.has("coverage"))
        throw new Error(
          t("app.confirm_complete_coverage_of_the_transaction_period"),
        );
      update(
        importTransactions(model, rows, {
          poolId: get("pool"),
          date: get("date"),
          amount: get("amount"),
          category: get("category"),
          from: get("from"),
          to: get("to"),
          opening: get("opening"),
        }),
      );
      csv = undefined;
      feedback(t("app.transaction_reconstruction_imported"));
      render(false);
    } catch (issue) {
      message.textContent = validationMessage(issue);
    }
  });
  panel.append(form);
  return panel;
}

function paymentsAndPrices() {
  const section = start(
    t("app.record_payments_and_prices"),
    t("app.link_payments_to_the_relevant_due_dates"),
  );
  const meta = (activeFx() ?? bundled).metadata;
  const complete = toggle(
    "completeLedger",
    t("app.have_accounted_for_all_payments_that_could"),
    model.policy.paymentsComplete,
  );
  complete.querySelector("input")!.addEventListener("change", (event) => {
    update({
      ...model,
      policy: {
        ...model.policy,
        paymentsComplete: (event.currentTarget as HTMLInputElement).checked,
      },
    });
  });
  section.append(
    records("payments"),
    complete,
    marketPanel(),
    records("prices"),
    pricePanel(),
    el(
      "aside",
      { class: "callout" },
      el("h3", {}, t("app.bundled_market_data")),
      el(
        "p",
        {},
        t(
          "app.european_central_bank_business_day_usd_per",
          meta.count.toLocaleString("en"),
          meta.first,
          meta.last,
          meta.retrieved,
        ),
      ),
      el("p", {}, t("app.dated_metal_quotes_apply_to_their_effective")),
      el("p", {}, marketFreshness(meta.last, activeFx() ?? bundled)),
      link(
        t("app.ecb_reference_rates_and_publication_rules"),
        "https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html",
      ),
    ),
    actions(3, t("app.review_calculation")),
  );
  return section;
}

function pricePanel() {
  const panel = el(
    "details",
    { class: "record-section" },
    el("summary", {}, t("app.import_historical_price_csv")),
  );
  panel.append(
    el(
      "p",
      { class: "muted" },
      t("app.use_columns_date_benchmark_and_value_enter"),
    ),
    filePicker("prices", t("app.load_historical_price_csv")),
  );
  if (!priceCsv) return panel;
  const rows = priceCsv;
  panel.open = true;
  const message = el("p", { role: "alert", class: "error" });
  const form = el(
    "form",
    { class: "editor", "aria-label": t("app.historical_price_csv") },
    el(
      "div",
      { class: "fields two" },
      field(t("app.csv_price_source"), valueInput("source", "", "text", true)),
      field(
        t("app.csv_retrieval_date_optional"),
        valueInput("retrieved", "", "date"),
      ),
    ),
    message,
    el(
      "button",
      { type: "submit", class: "primary" },
      t("app.import_dated_prices"),
    ),
  );
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = formData(form);
    try {
      update(
        importPrices(
          model,
          rows,
          String(data.get("source")),
          String(data.get("retrieved")) || undefined,
        ),
      );
      priceCsv = undefined;
      feedback(t("app.historical_prices_imported"));
      render(false);
    } catch (issue) {
      message.textContent = validationMessage(issue);
    }
  });
  panel.append(form);
  return panel;
}

function results() {
  const stage = start(
    t("app.review_your_calculation"),
    t("app.check_the_period_wealth_evidence_and_ledger"),
  );
  const summary = el(
    "dl",
    { class: "metrics" },
    el(
      "div",
      {},
      el("dt", {}, t("app.period")),
      el(
        "dd",
        {},
        localDateLabel(model.period.from) +
          tr(" to ", " au ", " إلى ") +
          localDateLabel(model.period.to),
      ),
    ),
    el(
      "div",
      {},
      el("dt", {}, t("app.monetary_nisab")),
      el(
        "dd",
        {},
        model.policy.nisab === "lower"
          ? t("app.lower_of_gold_and_silver")
          : model.policy.nisab === "gold"
            ? t("app.gold")
            : t("app.silver"),
      ),
    ),
    el(
      "div",
      {},
      el("dt", {}, t("app.wealth_evidence")),
      el(
        "dd",
        {},
        t(
          "app.observations_period_limits",
          model.observations.length,
          model.constraints.length,
        ),
      ),
    ),
    el(
      "div",
      {},
      el("dt", {}, t("app.payment_and_price_records")),
      el(
        "dd",
        {},
        t(
          "app.payments_and_prices_count",
          model.payments.length,
          model.prices.length,
        ),
      ),
    ),
  );
  const calculateButton = button(
    workerClient.isBusy() ? t("app.calculating") : t("app.calculate_zakat"),
    () => startCalculation("advanced"),
    "primary",
  );
  calculateButton.disabled = workerClient.isBusy();
  stage.append(
    summary,
    el(
      "div",
      { class: "actions continuation" },
      button(t("app.back"), () => navigate(2)),
      calculateButton,
    ),
  );
  if (result) stage.append(printResults(result, model));
  return stage;
}

function startCalculation(
  mode: "advanced" | "assisted" = "advanced",
  focusResult = true,
) {
  if (mode === "assisted") attemptedAnnual = epoch;
  try {
    feedback("");
    workerClient.run(
      {
        model,
        dataset: activeFx() ?? bundled,
        metals: activeMetals(),
        mode,
        exchange: annualFx(),
        language: language(),
      },
      (reply) => {
        if ("result" in reply) result = reply.result;
        else if ("comparison" in reply) comparison = reply.comparison;
        else feedback(reply.error, true);
        render(false);
        if (
          focusResult &&
          ((advanced && step === 3) || (!advanced && annualStep === 3))
        )
          document.querySelector<HTMLElement>(".result-state")?.focus();
      },
      t("app.the_calculation_worker_could_not_start_in"),
    );
  } catch (issue) {
    workerClient.reset();
    feedback(validationMessage(issue), true);
  }
  render(false);
}

const savedLanguage = readPreference(languagePreference);
applyLanguage(
  chooseLanguage(savedLanguage ? [savedLanguage] : navigator.languages),
);
setTheme();
render(false);
