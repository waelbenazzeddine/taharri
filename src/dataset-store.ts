import { isSecondaryCurrency, type SecondaryCurrency } from "./currency";
import { annualExchangeData, bundled, bundledMetals } from "./dataset";
import type { FxDataset, MetalDataset } from "./market";
import type { CalculationCurrency } from "./schema";

export type { SecondaryCurrency };
export type BundledMetalDataset = MetalDataset & {
  metadata: { last: string; retrieved: string; catalog: string };
};

export const marketMeta = {
  usd: bundled.metadata,
  metals: {
    version: bundledMetals.version,
    last: bundledMetals.metadata.last,
    retrieved: bundledMetals.metadata.retrieved,
    catalog: bundledMetals.metadata.catalog,
  },
  currencies: {
    GBP: annualExchangeData.GBP.metadata,
    CAD: annualExchangeData.CAD.metadata,
    CHF: annualExchangeData.CHF.metadata,
  },
};

export function getBundledUsd(): FxDataset | undefined {
  return bundled;
}

export function getBundledMetals(): BundledMetalDataset | undefined {
  return bundledMetals;
}

export function getBundledAnnualExchange(
  currency: SecondaryCurrency,
): FxDataset | undefined {
  return annualExchangeData[currency];
}

export async function ensurePrimaryMarket(): Promise<void> {
  /* Primary market snapshots are bundled synchronously in the offline build. */
}

export async function ensureAnnualExchange(
  currency: CalculationCurrency,
): Promise<FxDataset | undefined> {
  if (isSecondaryCurrency(currency)) {
    return annualExchangeData[currency];
  }
  return undefined;
}
