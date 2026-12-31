import { en } from './locales/en.js';
import { hi } from './locales/hi.js';
import type { Locale, MessageKey, Messages, Vars } from './types.js';

export type { Locale, MessageKey, Messages, Vars };
export { en, hi };

export const messages: Record<Locale, Messages> = { hi, en };
export const LOCALES: readonly Locale[] = ['hi', 'en'];
export const DEFAULT_LOCALE: Locale = 'hi';

function lookup(m: Messages, key: string): string | undefined {
  let node: unknown = m;
  for (const part of key.split('.')) {
    if (node && typeof node === 'object' && part in node)
      node = (node as Record<string, unknown>)[part];
    else return undefined;
  }
  return typeof node === 'string' ? node : undefined;
}

/** Replaces {{name}} placeholders. Unknown placeholders are left visible so they get noticed. */
export function interpolate(text: string, vars?: Vars): string {
  if (!vars) return text;
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/**
 * const t = createTranslator('hi'); t('auth.codeSentTo', { phone: '98765…' })
 * Falls back to English, then to the key itself.
 */
export function createTranslator(locale: Locale) {
  const primary = messages[locale] ?? messages[DEFAULT_LOCALE];
  return (key: MessageKey, vars?: Vars): string =>
    interpolate(lookup(primary, key) ?? lookup(en, key) ?? key, vars);
}

/** Picks the best supported locale from an Accept-Language header or browser/device list. */
export function pickLocale(preferred: string | readonly string[] | undefined | null): Locale {
  const list = typeof preferred === 'string' ? preferred.split(',') : (preferred ?? []);
  for (const item of list) {
    const code = item.trim().split(';')[0]?.slice(0, 2).toLowerCase();
    if (code === 'hi' || code === 'en') return code;
  }
  return DEFAULT_LOCALE;
}
