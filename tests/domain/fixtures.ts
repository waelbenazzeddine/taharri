import { bundled } from "../../src/dataset";
import { newSave } from "../../src/storage";
import type { Range, Save } from "../../src/schema";

export const START = "2024-07-08";
export const DUE = "2025-06-27";
export const fixed = (value: string): Range => ({ min: value, max: value });

export function example(from = START, to = DUE): Save {
  const value = newSave(to, from);
  value.policy.nisab = "gold";
  value.policy.paymentsComplete = true;
  value.metalDataset = undefined;
  value.prices = [
    {
      id: "benchmark",
      kind: "gold",
      from,
      to,
      basis: "period",
      value: fixed("50"),
      source: "Synthetic test fixture",
    },
  ];
  return value;
}

export function credit(value: Range, date = DUE): Save["payments"][number] {
  return {
    id: "payment",
    from: date,
    to: date,
    due: DUE,
    kind: "zakat",
    unit: "EUR",
    value,
    confirmed: true,
    note: "",
  };
}

export { bundled };
