export const bundledCurrencies = ["EUR", "USD", "GBP", "CAD", "CHF"] as const;
export type BundledCurrency = (typeof bundledCurrencies)[number];
export const secondaryCurrencies = ["GBP", "CAD", "CHF"] as const;
export type SecondaryCurrency = (typeof secondaryCurrencies)[number];

export function isBundledCurrency(code: string): code is BundledCurrency {
  return (bundledCurrencies as readonly string[]).includes(code);
}

export function isSecondaryCurrency(code: string): code is SecondaryCurrency {
  return (secondaryCurrencies as readonly string[]).includes(code);
}
