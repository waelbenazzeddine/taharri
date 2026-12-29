import "./style.css";
import "./taharri.css";
import blossom from "./assets/identity/blossom.svg?inline";
import { annualDates } from "./annual";
import { annualView } from "./annual-ui";
import {
  ensureAnnualExchange,
  ensurePrimaryMarket,
  getBundledAnnualExchange,
  getBundledMetals,
  getBundledUsd,
  marketMeta,
} from "./dataset-store";
import { button, el, link } from "./dom";
import { renderGuidePanel } from "./guide-ui";
import { headerIcon, iconLabel, renderMasthead } from "./header-ui";
import {
  chooseLanguage,
  currencyLabel,
  decimalInput,
  displayNote,
  ensureLocale,
  language,
  localDateLabel,
  localDecimal,
  setLanguage,
  t,
  type Language,
} from "./i18n";
import type { FxDataset, MetalDataset } from "./market";
import {
  currencyControl as makeCurrencyControl,
  fxPicker as makeFxPicker,
  marketPanel as makeMarketPanel,
  openMarketPanel,
  resetMarketPanel,
  type MarketContext,
} from "./market-panel";
import { recordsPanel, type RecordsContext } from "./records-ui";
import { nisabHintForDate } from "./savings-ui";
import type { Comparison } from "./scenarios";
import {
  isSecondaryCurrency,
  saveSchema,
  type RowKey,
  type Save,
} from "./schema";
import { scholarlyNotice } from "./scholarly-notice";
import { FILE_LIMIT, newSave, readSave, validationMessage } from "./storage";
import { WorkerClient } from "./worker-client";

type CalcState =
  | { status: "idle" }
  | { status: "running"; epoch: number }
  | { status: "ready"; epoch: number; comparison: Comparison }
  | { status: "error"; epoch: number };

const root = document.querySelector<HTMLElement>("#app")!;

const initialModel = () => saveSchema.parse(newSave());
let model = initialModel();
let annualStep = 0;
let annualEdit: string | undefined;
let edit: { key: RowKey; id: string | null } | undefined;
let metals: MetalDataset | undefined;
let archivedFx: FxDataset | undefined;
let archivedAnnualFx: FxDataset | undefined;
let calc: CalcState = { status: "idle" };
let epoch = 0;
let languageSeq = 0;
let dirty = false;
let notice = "";
let error = false;
let importing = false;
let headerSettled = false;
let confirmingClear = false;
let guideOpen = false;
const recordPages: Partial<Record<RowKey, number>> = {};
const workerClient = new WorkerClient();

const hasValidFx = () =>
  model.dataset === marketMeta.usd.version ||
  archivedFx?.metadata.version === model.dataset;

const activeFx = () =>
  model.dataset === marketMeta.usd.version
    ? getBundledUsd()
    : archivedFx?.metadata.version === model.dataset
      ? archivedFx
      : undefined;

const hasValidMetals = () =>
  !model.metalDataset ||
  model.metalDataset === marketMeta.metals.version ||
  metals?.version === model.metalDataset;

const activeMetals = () =>
  model.metalDataset === marketMeta.metals.version
    ? getBundledMetals()
    : metals?.version === model.metalDataset
      ? metals
      : undefined;

const hasValidAnnualFx = () => {
  const currency = model.annual.currency;
  const version = model.annual.currencyDataset;
  if (!currency || !isSecondaryCurrency(currency)) return true;
  return (
    marketMeta.currencies[currency].version === version ||
    archivedAnnualFx?.metadata.version === version
  );
};

const annualFx = () => {
  const currency = model.annual.currency;
  const version = model.annual.currencyDataset;
  if (!currency || !isSecondaryCurrency(currency)) return undefined;
  return marketMeta.currencies[currency].version === version
    ? getBundledAnnualExchange(currency)
    : archivedAnnualFx?.metadata.version === version
      ? archivedAnnualFx
      : undefined;
};

const currencyVersions = Object.fromEntries(
  Object.entries(marketMeta.currencies).map(([code, meta]) => [
    code,
    meta.version,
  ]),
);

const recordsCtx: RecordsContext = {
  model: () => model,
  edit: () => edit,
  setEdit: (next) => {
    edit = next;
  },
  page: (key) => recordPages[key] ?? 0,
  setPage: (key, value) => {
    recordPages[key] = value;
  },
  update,
  feedback,
  render,
};

const marketCtx: MarketContext = {
  model: () => model,
  activeFx,
  annualFx,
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
  records: (key, collapsed) => recordsPanel(recordsCtx, key, collapsed),
};

window.addEventListener("beforeunload", (event) => {
  if (!dirty) return;
  event.preventDefault();
  event.returnValue = "";
});

const themeKey = "missed-zakat-theme";
const languageKey = "taharri-language";
const motionKey = "taharri-motion";
const draftStorageKey = "taharri-session-draft-v2";

function persistDraft() {
  try {
    const hasContent =
      model.annual.started ||
      model.payments.length > 0 ||
      model.prices.length > 0;
    if (!hasContent) {
      sessionStorage.removeItem(draftStorageKey);
      return;
    }
    sessionStorage.setItem(
      draftStorageKey,
      JSON.stringify({ model, step: annualStep }),
    );
  } catch {
    /* Optional session draft persistence. */
  }
}

function clearDraft() {
  try {
    sessionStorage.removeItem(draftStorageKey);
  } catch {
    /* Optional session draft persistence. */
  }
}

function restoreDraft() {
  try {
    const raw = sessionStorage.getItem(draftStorageKey);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { model?: unknown; step?: unknown };
    if (!parsed || typeof parsed !== "object" || !parsed.model) return;
    model = readSave(JSON.stringify(parsed.model));
    if (
      typeof parsed.step === "number" &&
      Number.isInteger(parsed.step) &&
      parsed.step >= 0 &&
      parsed.step <= 3
    ) {
      annualStep = parsed.step;
    }
    dirty = model.annual.started || model.payments.length > 0;
  } catch {
    clearDraft();
  }
}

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

let dark =
  readPreference(themeKey) === "dark" ||
  (readPreference(themeKey) === null &&
    matchMedia("(prefers-color-scheme: dark)").matches);

function setTheme() {
  document.documentElement.setAttribute("data-theme-switching", "");
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]',
  );
  if (meta) meta.content = dark ? "#191216" : "#fffaf7";
  void document.documentElement.offsetHeight;
  document.documentElement.removeAttribute("data-theme-switching");
  storePreference(themeKey, dark ? "dark" : "light");
}

let motionPaused = readPreference(motionKey) === "paused";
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
  iconLabel(control, label);
  control.setAttribute(
    "aria-pressed",
    String(motionPaused && !reducedMotion.matches),
  );
  control.replaceChildren(
    headerIcon(motionPaused && !reducedMotion.matches ? "play" : "pause"),
  );
}

function ensureActiveStepVisible(scroller: HTMLElement | null) {
  const activeStep = scroller?.querySelector<HTMLElement>(".step.active");
  if (!scroller || !activeStep) return;
  const sRect = scroller.getBoundingClientRect();
  const aRect = activeStep.getBoundingClientRect();
  const margin = 20;
  if (aRect.right > sRect.right - margin) {
    scroller.scrollLeft += aRect.right - (sRect.right - margin);
  } else if (aRect.left < sRect.left + margin) {
    scroller.scrollLeft -= sRect.left + margin - aRect.left;
  }
}

const scrollObserver = new ResizeObserver((entries) => {
  for (const { target } of entries) {
    if (target.classList.contains("category-scroll")) {
      ensureActiveStepVisible(target as HTMLElement);
      continue;
    }
    const region = target.closest<HTMLElement>(".assessment-scroll");
    if (region)
      region.tabIndex = region.scrollWidth > region.clientWidth ? 0 : -1;
  }
});
reducedMotion.addEventListener("change", syncMotion);
document.addEventListener("visibilitychange", syncMotion);
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (guideOpen) {
    guideOpen = false;
    render(false);
    document.querySelector<HTMLElement>("#guide-control")?.focus();
    return;
  }
  if (confirmingClear) {
    confirmingClear = false;
    render(false);
    return;
  }
  if (annualEdit !== undefined) {
    annualEdit = undefined;
    render(false);
    return;
  }
  if (edit !== undefined) {
    edit = undefined;
    render(false);
  }
});

function applyLanguage(next: Language) {
  setLanguage(next);
  document.documentElement.lang = next;
  document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
  document.title = t("app.document_title");
}

type DraftControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const draftSelector = 'input:not([type="file"]), select, textarea';

function draftKey(control: DraftControl) {
  const form = control.closest("form");
  const forms = [...root.querySelectorAll("main form")];
  const formIndex = form ? forms.indexOf(form) : -1;
  return `${formIndex}:${control.name}`;
}

function captureFormState() {
  const drafts = new Map<string, { value: string; checked: boolean }>();
  const controls = root.querySelectorAll<DraftControl>(`main ${draftSelector}`);
  let focusedKey: string | undefined;
  for (const control of controls) {
    if (!control.name) continue;
    const key = draftKey(control);
    if (document.activeElement === control) focusedKey = key;
    drafts.set(key, {
      value:
        control instanceof HTMLInputElement && control.inputMode === "decimal"
          ? decimalInput(control.value)
          : control.value,
      checked: control instanceof HTMLInputElement && control.checked,
    });
  }
  const disclosed = [
    ...root.querySelectorAll<HTMLDetailsElement>("main details"),
  ].map((element) => element.open);
  return { drafts, disclosed, focusedKey };
}

function restoreFormState(
  state: ReturnType<typeof captureFormState>,
  restoreFocus = false,
) {
  const updatedControls = root.querySelectorAll<DraftControl>(
    `main ${draftSelector}`,
  );
  for (const control of updatedControls) {
    if (!control.name) continue;
    const key = draftKey(control);
    const saved = state.drafts.get(key);
    if (!saved) continue;
    const changed = control.value !== saved.value;
    control.value =
      control instanceof HTMLInputElement && control.inputMode === "decimal"
        ? localDecimal(saved.value)
        : saved.value;
    if (control instanceof HTMLInputElement && control.type === "checkbox")
      control.checked = saved.checked;
    if (changed && control instanceof HTMLSelectElement && control.form)
      control.dispatchEvent(new Event("change"));
    if (restoreFocus && key === state.focusedKey)
      control.focus({ preventScroll: true });
  }
  root
    .querySelectorAll<HTMLDetailsElement>("main details")
    .forEach((element, index) => {
      if (index in state.disclosed) element.open = state.disclosed[index];
    });
}

async function changeLanguage(next: Language) {
  if (next === language()) return;
  const seq = ++languageSeq;
  const formState = captureFormState();

  await ensureLocale(next);
  if (seq !== languageSeq) return;

  const shouldRecalculate =
    annualStep === 3 &&
    model.annual.started &&
    (calc.status === "ready" ||
      calc.status === "running" ||
      calc.status === "error");

  if (calc.status !== "idle") {
    workerClient.cancel();
    epoch++;
    calc = shouldRecalculate
      ? { status: "running", epoch }
      : { status: "idle" };
  }

  applyLanguage(next);
  storePreference(languageKey, next);
  feedback("");
  render(false);
  restoreFormState(formState);
  root
    .querySelector<HTMLElement>("#language-control")
    ?.focus({ preventScroll: true });

  if (shouldRecalculate) void startCalculation(false);
}

function update(next: unknown, markDirty = true) {
  model = saveSchema.parse(next);
  workerClient.cancel();
  epoch++;
  calc = { status: "idle" };
  confirmingClear = false;
  if (markDirty) dirty = true;
  persistDraft();
}

function feedback(message: string, isError = false) {
  notice = message;
  error = isError;
}

async function ensureMarketForSession() {
  const rev = epoch;
  const hadPrimary = Boolean(getBundledUsd() && getBundledMetals());
  await ensurePrimaryMarket();
  const cur = model.annual.currency;
  const hadExchange =
    !cur || !isSecondaryCurrency(cur) || Boolean(getBundledAnnualExchange(cur));
  if (cur && isSecondaryCurrency(cur)) {
    await ensureAnnualExchange(cur);
  }
  if (rev !== epoch || (hadPrimary && hadExchange)) return;
  if (annualStep === 1) {
    // Patch Step 2 Nisab hints in place so background chunk loading never wipes unsaved input.
    const fx = activeFx() ?? getBundledUsd();
    const metalsData = activeMetals();
    const exchangeData = annualFx();
    root
      .querySelectorAll<HTMLElement>("main [data-nisab-date]")
      .forEach((node) => {
        const targetDate = node.dataset.nisabDate;
        if (!targetDate) return;
        const text = nisabHintForDate(
          model,
          targetDate,
          fx,
          metalsData,
          exchangeData,
        );
        node.textContent = text ?? "";
        node.hidden = !text;
      });
    return;
  }
  const formState = captureFormState();
  render(false);
  restoreFormState(formState, true);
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

async function openSaveFile(input: HTMLInputElement) {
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
    update(readSave(text), false);
    dirty = false;
    annualStep = model.annual.started ? 1 : 0;
    annualEdit = undefined;
    edit = undefined;
    resetMarketPanel();
    feedback(t("app.save_imported_review_the_evidence_and_policy"));
    void ensureMarketForSession();
  } catch (issue) {
    feedback(validationMessage(issue), true);
  } finally {
    importing = false;
    render(false);
  }
}

function saveActionControls() {
  const input = el("input", {
    type: "file",
    accept: ".json,application/json",
    class: "visually-hidden",
    tabindex: "-1",
    "aria-hidden": "true",
    "aria-label": t("app.import_save"),
  });
  input.addEventListener("change", () => {
    void openSaveFile(input);
  });
  return el(
    "div",
    { class: "actions save-actions" },
    el(
      "span",
      { class: "file-control" },
      button(t("app.import_save"), () => input.click()),
      input,
    ),
    button(t("app.export_save"), download),
  );
}

function firstUnfilledDate(current: Save) {
  if (current.annual.schedule === "known") return undefined;
  const filled = new Set(
    current.annual.rows
      .filter((row) => row.wealth || row.eligibility === "none")
      .map((row) => row.date),
  );
  return annualDates(current).find((date) => !filled.has(date));
}

function goAnnual(position: number) {
  annualStep = position;
  annualEdit =
    position === 1 && model.annual.started && model.annual.rows.length === 0
      ? firstUnfilledDate(model)
      : undefined;
  edit = undefined;
  confirmingClear = false;
  feedback("");
  persistDraft();
  render(true);
  if (position >= 1) void ensureMarketForSession();
}

function openGuidePanel() {
  guideOpen = true;
  render(false);
  const panel = document.querySelector<HTMLElement>("#taharri-guide");
  panel?.setAttribute("tabindex", "-1");
  panel?.focus({ preventScroll: true });
  panel?.scrollIntoView({ block: "nearest" });
}

function openMarketOnPayments() {
  openMarketPanel();
  goAnnual(2);
  document
    .querySelector<HTMLElement>(".market-panel input, .market-panel select")
    ?.focus({ preventScroll: true });
}

function openDateOnSavings(date: string) {
  annualStep = 1;
  annualEdit = date;
  edit = undefined;
  confirmingClear = false;
  feedback("");
  persistDraft();
  render(true);
  document
    .querySelector<HTMLElement>('.annual-row .editor input[name="wealthMin"]')
    ?.focus({ preventScroll: true });
}

function migrationText(entry: string) {
  return displayNote(entry);
}

async function startCalculation(focusResult = true) {
  const requestEpoch = epoch;
  calc = { status: "running", epoch: requestEpoch };
  render(false);
  try {
    await ensurePrimaryMarket();
    const cur = model.annual.currency;
    if (cur && isSecondaryCurrency(cur)) {
      await ensureAnnualExchange(cur);
    }
    if (requestEpoch !== epoch) return;
    const dataset = activeFx() ?? getBundledUsd();
    if (!dataset) throw new Error(t("worker.exchange_rate_snapshot_missing"));
    feedback("");
    workerClient.run(
      {
        model,
        dataset,
        metals: activeMetals(),
        exchange: annualFx(),
        language: language(),
      },
      (reply) => {
        if (requestEpoch !== epoch) return;
        if ("comparison" in reply) {
          calc = {
            status: "ready",
            epoch: requestEpoch,
            comparison: reply.comparison,
          };
        } else {
          calc = { status: "error", epoch: requestEpoch };
          feedback(reply.error, true);
        }
        render(false);
        if (focusResult && annualStep === 3)
          document.querySelector<HTMLElement>(".result-state")?.focus();
      },
      t("app.the_calculation_worker_could_not_start_in"),
    );
  } catch (issue) {
    if (requestEpoch !== epoch) return;
    workerClient.reset();
    calc = { status: "error", epoch: requestEpoch };
    feedback(validationMessage(issue), true);
    render(false);
  }
}

function render(focus: boolean) {
  const isHome = annualStep === 0;
  if (!root.querySelector(".atmosphere")) {
    const petals = el("div", { class: "petals", "aria-hidden": "true" });
    for (let i = 0; i < 10; i++) petals.append(el("i"));
    root.append(
      el(
        "a",
        {
          class: "visually-hidden skip-link",
          href: "#main-content",
          tabindex: "0",
        },
        t("app.skip_to_calculator"),
      ),
      el("div", { class: "atmosphere", "aria-hidden": "true" }),
      petals,
    );
  }
  const skip = root.querySelector(".skip-link");
  if (skip) skip.textContent = t("app.skip_to_calculator");

  const oldTop = root.querySelector<HTMLElement>(".masthead");
  const modeKey = `${language()}:${isHome ? "home" : "inner"}`;
  if (!oldTop || oldTop.dataset.mode !== modeKey) {
    const top = renderMasthead({
      isHome,
      settled: headerSettled,
      dark,
      guideOpen,
      onLanguage: (next) => {
        void changeLanguage(next);
      },
      onToggleGuide: () => {
        guideOpen = !guideOpen;
        render(false);
        if (guideOpen) {
          const panel = document.querySelector<HTMLElement>("#taharri-guide");
          panel?.setAttribute("tabindex", "-1");
          panel?.focus({ preventScroll: true });
        }
      },
      onToggleTheme: () => {
        dark = !dark;
        setTheme();
        const control = root.querySelector<HTMLButtonElement>("#theme-control");
        if (control) {
          control.setAttribute("aria-pressed", String(dark));
          iconLabel(control, dark ? t("app.light_theme") : t("app.dark_theme"));
        }
      },
      onToggleMotion: () => {
        motionPaused = !motionPaused;
        storePreference(motionKey, motionPaused ? "paused" : "playing");
        syncMotion();
      },
      saveControls: saveActionControls,
    });
    if (oldTop) oldTop.replaceWith(top);
    else root.append(top);
    headerSettled = true;
    syncMotion();
  } else {
    const guideBtn = oldTop.querySelector<HTMLButtonElement>("#guide-control");
    guideBtn?.setAttribute("aria-expanded", String(guideOpen));
  }

  const navList = el("div", { class: "steps category-list" });
  [
    t("app.period"),
    t("app.savings"),
    t("app.payments"),
    t("app.estimate"),
  ].forEach((name, i) => {
    const active = i === annualStep;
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
    item.addEventListener("click", () => goAnnual(i));
    navList.append(item);
  });
  const nav = el(
    "nav",
    { "aria-label": t("app.calculator_steps"), class: "category-bar" },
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
  body.append(
    scholarlyNotice(annualStep === 1 || annualStep === 2),
    ...(guideOpen
      ? [
          renderGuidePanel({
            step: annualStep,
            onClose: () => {
              guideOpen = false;
              render(false);
              document.querySelector<HTMLElement>("#guide-control")?.focus();
            },
            onGoStep: (step) => {
              guideOpen = false;
              goAnnual(step);
            },
          }),
        ]
      : []),
    feedbackNode,
  );

  if (!hasValidFx()) {
    body.append(
      el(
        "aside",
        { class: "callout" },
        el("h3", {}, t("app.original_exchange_rate_snapshot_unavailable")),
        el("p", {}, t("app.load_the_original_exchange_rate_snapshot_to")),
        makeFxPicker(marketCtx),
        button(t("app.use_bundled_snapshot"), () => {
          update({ ...model, dataset: marketMeta.usd.version });
          feedback(t("app.market_snapshot_updated_for_the_next_calculation"));
          render(false);
        }),
      ),
    );
  }

  const currency = model.annual.currency;
  if (currency && isSecondaryCurrency(currency) && !hasValidAnnualFx()) {
    body.append(
      el(
        "aside",
        { class: "callout" },
        el("h3", {}, t("app.saved_currency_data_unavailable")),
        makeFxPicker(marketCtx, currency),
        button(t("app.use_bundled_snapshot"), () => {
          update({
            ...model,
            annual: {
              ...model.annual,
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
          ...model.migrationNotes.map((entry) =>
            el("li", {}, migrationText(entry)),
          ),
        ),
      ),
    );
  }

  if (!hasValidMetals() && annualStep !== 2) {
    body.append(
      el(
        "aside",
        { class: "callout" },
        el("h3", {}, t("app.saved_metal_data_unavailable")),
        el("p", {}, t("app.load_the_same_market_file_to_reproduce")),
        makeMarketPanel(marketCtx),
      ),
    );
  }

  const comparison =
    calc.status === "ready" && calc.epoch === epoch
      ? calc.comparison
      : undefined;
  const comparing = Boolean(
    model.annual.started &&
    annualStep === 3 &&
    !comparison &&
    (calc.status === "idle" || calc.status === "running"),
  );
  const comparisonFailed = Boolean(
    model.annual.started &&
    annualStep === 3 &&
    calc.status === "error" &&
    calc.epoch === epoch,
  );

  content.append(
    annualView({
      model,
      step: annualStep,
      editDate: annualEdit,
      go: goAnnual,
      openDate: openDateOnSavings,
      openGuide: openGuidePanel,
      openMarket: openMarketOnPayments,
      guideOpen,
      edit(date) {
        annualEdit = date;
        render(false);
        if (date) {
          document
            .querySelector<HTMLElement>(
              '.annual-row .editor input[name="wealthMin"], .annual-row .editor select',
            )
            ?.focus();
        }
      },
      save(next, message, position, nextEdit) {
        update(next);
        annualEdit =
          nextEdit !== undefined
            ? nextEdit || undefined
            : position === 1 && next.annual.rows.length === 0
              ? firstUnfilledDate(next)
              : undefined;
        if (position !== undefined) annualStep = position;
        persistDraft();
        feedback(message);
        render(position !== undefined);
        if (annualEdit && annualStep === 1) {
          document
            .querySelector<HTMLElement>(
              '.annual-row .editor input[name="wealthMin"]',
            )
            ?.focus({ preventScroll: true });
        }
        if (position !== undefined && position >= 1)
          void ensureMarketForSession();
      },
      prices: annualStep === 2 ? makeMarketPanel(marketCtx) : el("div", {}),
      detailedPayments:
        annualStep === 2
          ? recordsPanel(recordsCtx, "payments", true)
          : el("div", {}),
      metals: activeMetals(),
      fx: activeFx() ?? getBundledUsd(),
      exchange: annualFx(),
      currencyVersions,
      currencyControl: annualStep === 0 ? makeCurrencyControl(marketCtx) : null,
      comparison,
      comparing,
      comparisonFailed,
      retryComparison: () => {
        void startCalculation();
      },
    }),
  );

  if (annualStep === 3 && model.annual.started && calc.status === "idle") {
    const current = epoch;
    queueMicrotask(() => {
      if (annualStep === 3 && current === epoch && calc.status === "idle")
        void startCalculation();
    });
  }

  const context =
    model.annual.started && (annualStep === 1 || annualStep === 2)
      ? el(
          "aside",
          { class: "review-context" },
          el("h2", {}, t("app.review_period")),
          el(
            "dl",
            {},
            el("dt", {}, t("market-panel.calculation_currency")),
            el(
              "dd",
              {},
              el("bdi", {}, currencyLabel(model.annual.currency ?? "EUR")),
            ),
            el("dt", {}, t("app.working_first_date")),
            el("dd", {}, el("bdi", {}, localDateLabel(model.period.from))),
            el("dt", {}, t("app.review_through")),
            el("dd", {}, el("bdi", {}, localDateLabel(model.period.to))),
            el("dt", {}, t("app.monetary_nisab")),
            el(
              "dd",
              {},
              {
                lower: t("app.lower_of_gold_and_silver"),
                gold: t("app.gold"),
                silver: t("app.silver"),
              }[model.policy.nisab],
            ),
            ...(model.policy.offsets[0] !== 0
              ? [
                  el("dt", {}, t("annual-ui.hijri_calendar_offset")),
                  el(
                    "dd",
                    {},
                    {
                      "-2": t("annual-ui.hijri_offset_m2"),
                      "-1": t("annual-ui.hijri_offset_m1"),
                      "1": t("annual-ui.hijri_offset_p1"),
                      "2": t("annual-ui.hijri_offset_p2"),
                    }[String(model.policy.offsets[0])] ??
                      t("annual-ui.hijri_offset_0"),
                  ),
                ]
              : []),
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

  const offlineLink =
    import.meta.env.VITE_BUILD_TARGET === "web"
      ? el(
          "a",
          {
            href: "./taharri-offline.html",
            download: "taharri-offline.html",
          },
          t("app.offline_file"),
        )
      : null;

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
        offlineLink,
      ),
      confirmingClear
        ? el(
            "div",
            { class: "inline-confirm", role: "group" },
            el("span", {}, t("app.confirm_clear_prompt")),
            button(
              t("app.confirm_clear_yes"),
              () => {
                update(initialModel(), false);
                clearDraft();
                dirty = false;
                confirmingClear = false;
                annualStep = 0;
                annualEdit = undefined;
                metals = undefined;
                edit = undefined;
                resetMarketPanel();
                feedback(t("app.session_cleared"));
                render(true);
              },
              "danger-button",
            ),
            button(
              t("editors.cancel"),
              () => {
                confirmingClear = false;
                render(false);
              },
              "text-button",
            ),
          )
        : button(
            t("app.clear_session"),
            () => {
              confirmingClear = true;
              render(false);
              root
                .querySelector<HTMLElement>(".inline-confirm .danger-button")
                ?.focus();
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
    previousNav
      ?.querySelectorAll(".category-scroll")
      .forEach((item) => scrollObserver.unobserve(item));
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

  const scroller = nav.querySelector<HTMLElement>(".category-scroll");
  if (scroller) {
    scrollObserver.observe(scroller);
    ensureActiveStepVisible(scroller);
  }

  if (focus) {
    const heading = content.querySelector<HTMLElement>("h2");
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
    if (window.scrollY > nav.offsetTop) nav.scrollIntoView({ block: "start" });
  }
}

async function boot() {
  const savedLanguage = readPreference(languageKey);
  const initialLang = chooseLanguage(
    savedLanguage ? [savedLanguage] : navigator.languages,
  );
  await ensureLocale(initialLang);
  applyLanguage(initialLang);
  restoreDraft();
  setTheme();
  render(false);
  if (annualStep >= 1) void ensureMarketForSession();
}

void boot();
