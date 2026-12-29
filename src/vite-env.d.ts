/// <reference types="vite/client" />

declare module "virtual:market-meta" {
  import type { FxDataset } from "./market";
  export const marketMeta: {
    usd: FxDataset["metadata"];
    metals: {
      version: string;
      last: string;
      retrieved: string;
      catalog: string;
    };
    currencies: Record<"GBP" | "CAD" | "CHF", FxDataset["metadata"]>;
  };
}
