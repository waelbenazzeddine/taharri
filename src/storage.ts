import { diagnostic, language } from "./i18n";
import { z } from "zod";
import { civil, ordinal } from "./calendar";
import { bundled, bundledMetals } from "./dataset";
import { parseDateWindow } from "./approximate-date";
import { defaultAssistance } from "./reconstruction";
import { date, saveSchema, type Range, type Save } from "./schema";

export const FILE_LIMIT = 4_000_000;
const legacyNumber = z.number().finite().min(0).max(1e14);
const legacyAssets = z.object({
  liquidity: legacyNumber,
  gold_grams: legacyNumber,
  investments: legacyNumber,
  other: legacyNumber,
});
const legacy = z.object({
  version: z.literal("1.0"),
  saved_at: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}T/)
    .optional(),
  config: z.object({
    puberty_date_gregorian: date.optional().nullable(),
    total_zakat_already_paid: legacyNumber.optional(),
  }),
  data_points: z
    .array(
      z.object({
        id: z.string().max(48),
        date_gregorian: date,
        assets_min: legacyAssets,
        assets_max: legacyAssets,
        debts_max: legacyNumber,
        debts_min: legacyNumber,
      }),
    )
    .max(2500),
});

export function localDate(): string {
  const local = new Date();
  return civil(
    Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()) /
      86_400_000,
  );
}

export function newSave(
  to = localDate(),
  from = civil(ordinal(to) - 730),
): Save {
  return {
    version: 2,
    period: { from, to },
    policy: {
      nisab: "lower",
      debt: "no-unpaid-deduction",
      hawl: "continuous",
      calendar: "tabular-civil",
      offsets: [0],
      paymentsComplete: false,
      recentSavings: "review",
    },
    prices: [],
    payments: [],
    dataset: bundled.metadata.version,
    metalDataset: bundledMetals.version,
    migrationNotes: [],
    annual: {
      started: false,
      schedule: "estimate",
      rows: [],
      interruptions: [],
    },
  };
}

function decimal(n: number) {
  const value = n.toFixed(8).replace(/\.?0+$/, "");
  if (Number(value) !== n)
    throw new Error(
      diagnostic("storage.legacy_amount_exceeds_supported_decimal_precision"),
    );
  return value || "0";
}

function migrateLegacyV1(input: unknown): Save {
  const old = legacy.parse(input);
  const known = old.data_points.map((row) => row.date_gregorian).sort();
  const saved = old.saved_at?.slice(0, 10);
  const validSavedDate = date.safeParse(saved);
  const candidates = [...known];
  if (old.config.puberty_date_gregorian)
    candidates.push(old.config.puberty_date_gregorian);
  if (!candidates.length && !validSavedDate.success)
    throw new Error(diagnostic("storage.legacy_save_has_no_usable_dates"));
  const last =
    [known.at(-1), validSavedDate.data]
      .filter((value): value is string => !!value)
      .sort()
      .at(-1) ?? candidates[0];
  const first = candidates.sort()[0] ?? last;
  const model = newSave(last, first);
  model.prices = [];
  const memories = old.data_points
    .filter(
      (row) => row.assets_min.liquidity > 0 || row.assets_max.liquidity > 0,
    )
    .map((row, i) => ({
      id: "legacy" + i,
      when: parseDateWindow(row.date_gregorian),
      kind:
        row.assets_min.liquidity === row.assets_max.liquidity
          ? ("estimate" as const)
          : ("range" as const),
      value: {
        min: decimal(row.assets_min.liquidity),
        max: decimal(row.assets_max.liquidity),
      },
      note: "",
    }));
  if (memories.length) {
    model.annual.assistance = {
      ...structuredClone(defaultAssistance),
      memories,
    };
  }
  const paid = old.config.total_zakat_already_paid;
  if (paid)
    model.payments.push({
      id: "legacy-paid",
      kind: "unallocated",
      unit: "EUR",
      value: { min: decimal(paid), max: decimal(paid) },
      confirmed: false,
      note: "",
    });
  model.migrationNotes = [
    "storage.migration_review_period",
    "storage.migration_review_balances",
    "storage.migration_omitted_prices",
  ];
  return model;
}

const LEGACY_V2_TOP_KEYS = new Set([
  "pools",
  "observations",
  "constraints",
  "flows",
  "continuity",
  "events",
]);
const LEGACY_V2_POLICY_KEYS = new Set(["basis", "fx", "independent"]);

function normalizeLegacyV2(input: Record<string, unknown>): unknown {
  const hasLegacyFields = Object.keys(input).some((k) =>
    LEGACY_V2_TOP_KEYS.has(k),
  );
  const rawPolicy =
    input.policy &&
    typeof input.policy === "object" &&
    !Array.isArray(input.policy)
      ? (input.policy as Record<string, unknown>)
      : undefined;
  const hasLegacyPolicy = rawPolicy
    ? Object.keys(rawPolicy).some((k) => LEGACY_V2_POLICY_KEYS.has(k))
    : false;
  const rawAnnual =
    input.annual &&
    typeof input.annual === "object" &&
    !Array.isArray(input.annual)
      ? (input.annual as Record<string, unknown>)
      : undefined;
  const hasReviewPeriod = Boolean(rawAnnual && "reviewPeriod" in rawAnnual);
  const hasLegacyPayments =
    Array.isArray(input.payments) &&
    input.payments.some(
      (entry) =>
        entry &&
        typeof entry === "object" &&
        ("poolId" in entry ||
          (entry as Record<string, unknown>).unit === "gold" ||
          (entry as Record<string, unknown>).unit === "silver"),
    );

  if (
    !hasLegacyFields &&
    !hasLegacyPolicy &&
    !hasReviewPeriod &&
    !hasLegacyPayments &&
    rawAnnual
  ) {
    return input;
  }

  const next: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (!LEGACY_V2_TOP_KEYS.has(k)) next[k] = v;
  }

  let omittedAdvanced = false;
  for (const key of [
    "observations",
    "constraints",
    "flows",
    "continuity",
    "events",
  ]) {
    if (Array.isArray(input[key]) && (input[key] as unknown[]).length > 0)
      omittedAdvanced = true;
  }
  if (
    Array.isArray(input.pools) &&
    (input.pools as Array<Record<string, unknown>>).some(
      (p) => p && typeof p === "object" && p.unit && p.unit !== "EUR",
    )
  ) {
    omittedAdvanced = true;
  }

  if (rawPolicy) {
    const cleanPolicy: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawPolicy)) {
      if (!LEGACY_V2_POLICY_KEYS.has(k)) cleanPolicy[k] = v;
    }
    next.policy = cleanPolicy;
  }

  if (Array.isArray(input.payments)) {
    const cleanPayments: unknown[] = [];
    for (const item of input.payments) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        cleanPayments.push(item);
        continue;
      }
      const record = item as Record<string, unknown>;
      if (record.unit === "gold" || record.unit === "silver") {
        omittedAdvanced = true;
        continue;
      }
      const copy: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(record)) {
        if (k !== "poolId") copy[k] = v;
      }
      cleanPayments.push(copy);
    }
    next.payments = cleanPayments;
  }

  if (rawAnnual) {
    const cleanAnnual: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(rawAnnual)) {
      if (k === "reviewPeriod" && v && typeof v === "object") {
        next.period = v;
      } else {
        cleanAnnual[k] = v;
      }
    }
    next.annual = cleanAnnual;
  } else {
    next.annual = {
      started: false,
      schedule: "estimate",
      rows: [],
      interruptions: [],
    };
  }

  if (omittedAdvanced) {
    const existingNotes = Array.isArray(next.migrationNotes)
      ? [...(next.migrationNotes as unknown[])]
      : [];
    if (!existingNotes.includes("storage.migration_omitted_advanced")) {
      existingNotes.push("storage.migration_omitted_advanced");
    }
    next.migrationNotes = existingNotes;
  }

  return next;
}

export function unknownRange(): Range {
  return { min: "0", max: null };
}

export function readSave(text: string): Save {
  if (new TextEncoder().encode(text).length > FILE_LIMIT)
    throw new Error(diagnostic("storage.save_file_exceeds_mb"));
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(diagnostic("storage.save_file_is_not_valid_json"));
  }
  if (
    parsed &&
    typeof parsed === "object" &&
    !Array.isArray(parsed) &&
    Object.prototype.hasOwnProperty.call(parsed, "__proto__")
  ) {
    throw new Error(diagnostic("storage.save_file_is_not_valid_json"));
  }
  if (
    parsed &&
    typeof parsed === "object" &&
    "version" in parsed &&
    parsed.version === "1.0"
  ) {
    return saveSchema.parse(migrateLegacyV1(parsed));
  }
  const normalized =
    parsed &&
    typeof parsed === "object" &&
    !Array.isArray(parsed) &&
    (parsed as Record<string, unknown>).version === 2
      ? normalizeLegacyV2(parsed as Record<string, unknown>)
      : parsed;
  const saved = saveSchema.parse(normalized);
  if (
    saved.annual.started &&
    saved.annual.yearOnly &&
    !saved.annual.start &&
    saved.annual.schedule === "estimate"
  ) {
    saved.annual.start = parseDateWindow(
      saved.period.from.slice(0, 4),
      saved.period.from,
    );
  }
  return saved;
}

export function validationMessage(error: unknown): string {
  if (error instanceof z.ZodError)
    return error.issues
      .slice(0, 5)
      .map((entry) =>
        language() === "en" && entry.path.length
          ? entry.path.join(".") + " — " + entry.message
          : entry.message,
      )
      .join(" ");
  return error instanceof Error
    ? error.message
    : diagnostic("storage.the_operation_could_not_be_completed");
}
