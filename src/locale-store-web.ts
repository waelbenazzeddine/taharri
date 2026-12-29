import { z } from "zod";
import zodEn from "zod/v4/locales/en.js";
import type { MessageKey } from "./locales/en";

export type LocaleCode = "en" | "fr" | "ar";

const catalogs: Partial<Record<LocaleCode, Record<MessageKey, string>>> = {};
const zodLocales: Partial<
  Record<LocaleCode, () => ReturnType<typeof z.locales.en>>
> = { en: zodEn };

export function getCatalog(lang: LocaleCode): Record<MessageKey, string> {
  const catalog = catalogs[lang] ?? catalogs.en;
  if (!catalog) throw new Error(`Locale ${lang} not loaded`);
  return catalog;
}

export function applyZodLocale(lang: LocaleCode) {
  const loader = zodLocales[lang] ?? zodLocales.en;
  if (loader) z.config({ ...loader(), jitless: true });
}

export async function ensureLocale(lang: LocaleCode): Promise<void> {
  if (catalogs[lang] && zodLocales[lang]) return;
  if (lang === "fr") {
    const [{ fr }, { default: zodFr }] = await Promise.all([
      import("./locales/fr"),
      import("zod/v4/locales/fr.js"),
    ]);
    catalogs.fr = fr;
    zodLocales.fr = zodFr;
  } else if (lang === "ar") {
    const [{ ar }, { default: zodAr }] = await Promise.all([
      import("./locales/ar"),
      import("zod/v4/locales/ar.js"),
    ]);
    catalogs.ar = ar;
    zodLocales.ar = zodAr;
  } else {
    const { en } = await import("./locales/en");
    catalogs.en = en;
  }
}
