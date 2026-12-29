import type { FxDataset, MetalDataset } from "./market";
import type { Save } from "./schema";
import { compareAnnual, type Comparison } from "./scenarios";
import { setLanguage, t, type Language } from "./i18n";

export type WorkerRequest = {
  id: number;
  model: Save;
  dataset?: FxDataset;
  metals?: MetalDataset | null;
  exchange?: FxDataset | null;
  language?: Language;
};
export type WorkerReply =
  { id: number; comparison: Comparison } | { id: number; error: string };

let cachedDataset: FxDataset | undefined;
let cachedMetals: MetalDataset | undefined;
let cachedExchange: FxDataset | undefined;

self.addEventListener("message", (event: MessageEvent<WorkerRequest>) => {
  const { id, model, dataset, metals, exchange, language } = event.data;
  setLanguage(language ?? "en");
  if (dataset !== undefined) cachedDataset = dataset;
  if (metals !== undefined) cachedMetals = metals ?? undefined;
  if (exchange !== undefined) cachedExchange = exchange ?? undefined;
  try {
    if (!cachedDataset)
      throw new Error(t("worker.exchange_rate_snapshot_missing"));
    self.postMessage({
      id,
      comparison: compareAnnual(
        model,
        cachedDataset,
        cachedMetals,
        cachedExchange,
      ),
    } satisfies WorkerReply);
  } catch (issue) {
    self.postMessage({
      id,
      error:
        issue instanceof Error
          ? issue.message
          : t("worker.calculation_could_not_complete"),
    } satisfies WorkerReply);
  }
});
