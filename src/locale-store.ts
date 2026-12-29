import { z } from "zod";
import { ar as zodAr, en as zodEn, fr as zodFr } from "zod/locales";
import { ar } from "./locales/ar";
import { en, type MessageKey } from "./locales/en";
import { fr } from "./locales/fr";

export type LocaleCode = "en" | "fr" | "ar";

const catalogs: Record<LocaleCode, Record<MessageKey, string>> = { en, fr, ar };
const zodLocales = { en: zodEn, fr: zodFr, ar: zodAr };

export function getCatalog(lang: LocaleCode): Record<MessageKey, string> {
  return catalogs[lang];
}

export function applyZodLocale(lang: LocaleCode) {
  z.config({ ...zodLocales[lang](), jitless: true });
}

export async function ensureLocale(lang: LocaleCode): Promise<void> {
  void lang;
  /* All locales are bundled synchronously in the standalone offline build. */
}
