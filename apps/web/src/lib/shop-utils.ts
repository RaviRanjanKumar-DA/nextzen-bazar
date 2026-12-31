// Pure shop helpers (no Next.js imports), used by server and browser code and by node:test.
import type { Locale } from '@nextzen/i18n';

export const CITY_COOKIE = 'nz_city';

export const cityName = (c: { nameEn: string; nameHi: string }, locale: Locale) =>
  locale === 'hi' ? c.nameHi : c.nameEn;

/** Name in the reader's language; sellers may leave the Hindi name out. */
export const productName = (p: { name: string; nameHi?: string | null }, locale: Locale) =>
  (locale === 'hi' && p.nameHi) || p.name;

export const fileUrl = (id: string) => `${process.env.NEXT_PUBLIC_API_URL}/v1/files/${id}`;

export type ShopParams = Partial<
  Record<
    'q' | 'category' | 'minRupees' | 'maxRupees' | 'rating' | 'inStock' | 'sort' | 'page',
    string
  >
>;
const KEYS = [
  'q',
  'category',
  'minRupees',
  'maxRupees',
  'rating',
  'inStock',
  'sort',
  'page',
] as const;

/** Keeps the filters we know, one value each, without the blanks an HTML form sends. */
export function readShopParams(raw: Record<string, string | string[] | undefined>): ShopParams {
  const out: ShopParams = {};
  for (const k of KEYS) {
    const v = raw[k];
    const s = (Array.isArray(v) ? v[0] : v)?.trim();
    if (s) out[k] = s;
  }
  return out;
}

/** Link to the listing with some filters changed. Any change except the page goes back to page 1. */
export function shopHref(p: ShopParams, change: ShopParams = {}, path = '/shop'): string {
  const next: ShopParams = { ...p, ...('page' in change ? {} : { page: undefined }), ...change };
  const qs = new URLSearchParams();
  for (const k of KEYS) if (next[k] && !(k === 'page' && next[k] === '1')) qs.set(k, next[k]);
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

/** "249.50" → 24950 paise; null when it is not a price. */
export function parseRupees(s: string): number | null {
  const t = s.replace(/[,\s₹]/g, '');
  return /^\d{1,7}(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
}
