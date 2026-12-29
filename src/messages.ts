import { en, type MessageKey } from "./locales/en";
import { fr } from "./locales/fr";
import { ar } from "./locales/ar";

export type { MessageKey };
export const messages = Object.fromEntries(
  (Object.keys(en) as MessageKey[]).map((key) => [
    key,
    [en[key], fr[key], ar[key]] as const,
  ]),
) as Record<MessageKey, readonly [string, string, string]>;
