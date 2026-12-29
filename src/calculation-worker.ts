import { calculate, type Result } from "./engine";
import type { FxDataset, MetalDataset } from "./market";
import type { Save } from "./schema";
import { compareAnnual, type Comparison } from "./scenarios";
import { setLanguage, tr, type Language } from "./i18n";

export type WorkerRequest = {
  id: number;
  model: Save;
  dataset?: FxDataset;
  metals?: MetalDataset | null;
  exchange?: FxDataset | null;
  language?: Language;
  mode?: "advanced" | "assisted";
};
export type WorkerReply =
  | { id: number; result: Result }
  | { id: number; comparison: Comparison }
  | { id: number; error: string };

let cachedDataset: FxDataset | undefined;
let cachedMetals: MetalDataset | undefined;
let cachedExchange: FxDataset | undefined;

self.addEventListener("message", (event: MessageEvent<WorkerRequest>) => {
  const { id, model, dataset, metals, exchange, language, mode } = event.data;
  setLanguage(language ?? "en");
  if (dataset !== undefined) cachedDataset = dataset;
  if (metals !== undefined) cachedMetals = metals ?? undefined;
  if (exchange !== undefined) cachedExchange = exchange ?? undefined;
  try {
    if (!cachedDataset)
      throw new Error(
        tr(
          "Market exchange-rate snapshot is missing.",
          "L’historique des taux de change est manquant.",
          "بيانات أسعار الصرف غير متوفّرة.",
        ),
      );
    if (mode === "assisted") {
      self.postMessage({
        id,
        comparison: compareAnnual(
          model,
          cachedDataset,
          cachedMetals,
          cachedExchange,
        ),
      } satisfies WorkerReply);
      return;
    }
    self.postMessage({
      id,
      result: calculate(model, cachedDataset, cachedMetals),
    } satisfies WorkerReply);
  } catch (issue) {
    self.postMessage({
      id,
      error:
        issue instanceof Error
          ? issue.message
          : tr(
              "The calculation could not be completed.",
              "Le calcul n’a pas abouti.",
              "تعذّر إكمال الحساب.",
            ),
    } satisfies WorkerReply);
  }
});
