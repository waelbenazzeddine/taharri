import { parseDateWindow, reviewStart } from "./approximate-date";
import { marketMeta } from "./dataset-store";
import { t } from "./i18n";
import { defaultAssistance } from "./reconstruction";
import { saveSchema, type Save } from "./schema";
import { newSave } from "./storage";

export function exampleSave(): Save {
  const start = parseDateWindow("2023-06");
  const to = "2026-06-17";
  const from = reviewStart(start, to);
  const base = newSave(to, from);
  return saveSchema.parse({
    ...base,
    metalDataset: marketMeta.metals.version,
    payments: [
      {
        id: "example-payment-1",
        kind: "unallocated",
        unit: "EUR",
        from: "2025-07-01",
        to: "2025-07-31",
        when: parseDateWindow("2025-07"),
        value: { min: "120", max: "150" },
        confirmed: false,
        approximate: true,
        note: t("example.payment_note"),
      },
    ],
    annual: {
      started: true,
      schedule: "estimate",
      start,
      rows: [
        {
          date: "2024-06-03",
          eligibility: "estimate",
          wealth: { kind: "exact", value: { min: "7200", max: "7200" } },
          note: t("example.statement_note"),
        },
      ],
      interruptions: [],
      assistance: {
        ...structuredClone(defaultAssistance),
        method: "events",
        useProposals: true,
        memories: [
          {
            id: "example-mem-1",
            when: parseDateWindow("2023-06-15"),
            kind: "exact",
            value: { min: "5800", max: "5800" },
            note: t("example.initial_balance_note"),
          },
          {
            id: "example-mem-2",
            when: parseDateWindow("2026-06-01"),
            kind: "range",
            value: { min: "11200", max: "12400" },
            note: t("example.recent_balance_note"),
          },
        ],
        events: [
          {
            id: "example-evt-1",
            when: parseDateWindow("2024-11"),
            kind: "expense",
            value: { min: "1400", max: "1800" },
            note: t("example.repair_expense_note"),
          },
        ],
        reviews: [],
      },
    },
  });
}
