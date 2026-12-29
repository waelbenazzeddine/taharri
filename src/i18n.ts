import { applyZodLocale, ensureLocale, getCatalog } from "./locale-store";
import type { MessageKey } from "./locales/en";

export const languages = ["en", "fr", "ar"] as const;
export type Language = (typeof languages)[number];
let current: Language = "en";

export { ensureLocale };
export const language = () => current;

export function chooseLanguage(preferences: readonly string[]): Language {
  for (const preference of preferences) {
    const code = preference.toLowerCase().split(/[-_]/)[0];
    if (languages.includes(code as Language)) return code as Language;
  }
  return "en";
}

export function setLanguage(next: Language) {
  current = next;
  applyZodLocale(next);
}

const arabic = "٠١٢٣٤٥٦٧٨٩";
const persian = "۰۱۲۳۴۵۶۷۸۹";

export function asciiDigits(value: string) {
  return value.replace(/[٠-٩۰-۹]/g, (digit) =>
    String(
      arabic.includes(digit) ? arabic.indexOf(digit) : persian.indexOf(digit),
    ),
  );
}

export function decimalInput(value: string, locale = current) {
  const clean = asciiDigits(value.trim());
  if (/^[+-]?\d+(?:\.\d+)?$/.test(clean) || clean === "") return clean;
  const accepted =
    locale === "fr"
      ? /^[+-]?(?:\d+|\d{1,3}(?:[\u00a0\u202f ]\d{3})+)(?:,\d+)?$/
      : locale === "ar"
        ? /^[+-]?(?:\d+|\d{1,3}(?:٬\d{3})+)(?:٫\d+)?$/
        : /^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/;
  if (!accepted.test(clean)) return clean;
  if (locale === "fr")
    return clean.replace(/[\u00a0\u202f ]/g, "").replace(",", ".");
  if (locale === "ar") return clean.replaceAll("٬", "").replace("٫", ".");
  return clean.replaceAll(",", "");
}

export function localDecimal(value: string, group = false, locale = current) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value);
  if (!match) return value;
  const [, sign, whole, fraction] = match;
  const separator = locale === "fr" ? "," : locale === "ar" ? "٫" : ".";
  const grouping = locale === "fr" ? "\u202f" : locale === "ar" ? "٬" : ",";
  const digits = group
    ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, grouping)
    : whole;
  const text = sign + digits + (fraction ? separator + fraction : "");
  return locale === "ar"
    ? text.replace(/\d/g, (digit) => arabic[Number(digit)])
    : text;
}

export function isolate(text: string) {
  return current === "ar" ? "\u2066" + text + "\u2069" : text;
}

export function money(value: string, currency: string, prefixInEnglish = true) {
  const clean = value.replaceAll(",", "");
  if (current === "en") {
    const formatted = localDecimal(clean, true, "en");
    return prefixInEnglish
      ? currency + " " + formatted
      : formatted + " " + currency;
  }
  return isolate(localDecimal(clean, true)) + "\u00a0" + isolate(currency);
}

const dateFormatters: Partial<Record<Language, Intl.DateTimeFormat>> = {};
const pluralRuleCache: Partial<Record<Language, Intl.PluralRules>> = {};
const currencyNameCache: Partial<Record<Language, Intl.DisplayNames>> = {};

export function currencyLabel(code: string): string {
  try {
    const names = (currencyNameCache[current] ??= new Intl.DisplayNames(
      [current],
      { type: "currency" },
    ));
    const display = names.of(code);
    if (!display || display.toUpperCase() === code.toUpperCase()) return code;
    const formatted =
      current === "ar"
        ? display
        : display.charAt(0).toUpperCase() + display.slice(1);
    return `${isolate(code)} — ${formatted}`;
  } catch {
    return code;
  }
}

export function localDateLabel(value: string) {
  if (current === "en" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const formatter = (dateFormatters[current] ??= new Intl.DateTimeFormat(
    current === "ar" ? "ar-u-nu-arab" : "fr",
    {
      calendar: "gregory",
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    },
  ));
  return formatter.format(new Date(value + "T00:00:00Z"));
}

export type MessageId = MessageKey;
export type MessageParameter = string | number | bigint | undefined;

export function hasMessage(id: string): id is MessageId {
  return id in getCatalog(current);
}

export function displayNote(note: string): string {
  return hasMessage(note) ? t(note) : note;
}

export function t(id: MessageId, ...parameters: MessageParameter[]) {
  const pattern = getCatalog(current)[id];
  if (!parameters.length) return pattern;
  return pattern.replace(/\{(\d+)\}/g, (_match, index: string) => {
    const value = parameters[Number(index)];
    if (typeof value === "number" || typeof value === "bigint")
      return localDecimal(String(value));
    if (value && /^\d{4}-\d{2}-\d{2}$/.test(value))
      return isolate(localDateLabel(value));
    if (value && /^\d{4}-\d{2}$/.test(value)) return isolate(value);
    return value ?? "";
  });
}

type PluralForms = Record<
  Language,
  Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }
>;

export function pluralText(count: number, templates: PluralForms) {
  const forms = templates[current];
  const rules = (pluralRuleCache[current] ??= new Intl.PluralRules(current));
  const category = rules.select(count);
  return (forms[category] ?? forms.other).replace(
    "{0}",
    localDecimal(String(count)),
  );
}

// Diagnostic wording is resolved at the worker boundary. It is never persisted as financial input.
export const diagnostic = t;
