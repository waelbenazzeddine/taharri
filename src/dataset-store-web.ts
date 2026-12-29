import { marketMeta } from "virtual:market-meta";
import { isSecondaryCurrency, type SecondaryCurrency } from "./currency";
import type { FxDataset, MetalDataset } from "./market";
import type { CalculationCurrency } from "./schema";

export type { SecondaryCurrency };
export type BundledMetalDataset = MetalDataset & {
  metadata: { last: string; retrieved: string; catalog: string };
};

export { marketMeta };

let usdCache: FxDataset | undefined;
let metalsCache: BundledMetalDataset | undefined;
const annualCache: Partial<Record<SecondaryCurrency, FxDataset>> = {};

export function getBundledUsd(): FxDataset | undefined {
  return usdCache;
}

export function getBundledMetals(): BundledMetalDataset | undefined {
  return metalsCache;
}

export function getBundledAnnualExchange(
  currency: SecondaryCurrency,
): FxDataset | undefined {
  return annualCache[currency];
}

export async function ensurePrimaryMarket(): Promise<void> {
  if (usdCache && metalsCache) return;
  const [usdMod, metalsMod] = await Promise.all([
    usdCache ? Promise.resolve(null) : import("../data/processed/ecb-usd.json"),
    metalsCache
      ? Promise.resolve(null)
      : import("../data/processed/nbu-metals.json"),
  ]);
  if (usdMod) usdCache = usdMod.default as FxDataset;
  if (metalsMod)
    metalsCache = metalsMod.default as unknown as BundledMetalDataset;
}

export async function ensureAnnualExchange(
  currency: CalculationCurrency,
): Promise<FxDataset | undefined> {
  if (!isSecondaryCurrency(currency)) return undefined;
  if (annualCache[currency]) return annualCache[currency];
  const mod =
    currency === "GBP"
      ? await import("../data/processed/ecb-gbp.json")
      : currency === "CAD"
        ? await import("../data/processed/ecb-cad.json")
        : await import("../data/processed/ecb-chf.json");
  annualCache[currency] = mod.default as FxDataset;
  return annualCache[currency];
}
