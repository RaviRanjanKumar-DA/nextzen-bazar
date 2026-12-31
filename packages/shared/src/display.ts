// Small display helpers used by both the website and the mobile app.
import { DISPLAY_TIMEZONE } from './constants.js';

type Lang = 'hi' | 'en';

export const cityName = (c: { nameEn: string; nameHi: string }, locale: Lang) =>
  locale === 'hi' ? c.nameHi : c.nameEn;

/** Name in the reader's language; sellers may leave the Hindi name out. */
export const productName = (p: { name: string; nameHi?: string | null }, locale: Lang) =>
  (locale === 'hi' && p.nameHi) || p.name;

type DurationKey = 'services.mins' | 'services.hours' | 'services.hoursMinutes';
/** 90 → "1 h 30 min" in the reader's language. */
export function duration(
  t: (key: DurationKey, vars: Record<string, number>) => string,
  minutes: number,
): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return t('services.mins', { m });
  return m ? t('services.hoursMinutes', { h, m }) : t('services.hours', { h });
}

/** "Mon, 4 Jan" (IST). */
export const slotDay = (start: string, locale: Lang) =>
  new Intl.DateTimeFormat(locale === 'hi' ? 'hi-IN' : 'en-IN', {
    timeZone: DISPLAY_TIMEZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(start));

/** "8–10 am", "10 am–12 pm" (IST). */
export function slotTime(start: string, hours = 2): string {
  const h = (new Date(start).getTime() / 3_600_000 + 5.5) % 24;
  const half = (x: number) => (x % 24 < 12 ? 'am' : 'pm');
  const n = (x: number) => x % 12 || 12;
  const end = h + hours;
  return half(h) === half(end)
    ? `${n(h)}–${n(end)} ${half(end)}`
    : `${n(h)} ${half(h)}–${n(end)} ${half(end)}`;
}

/** "Mon, 4 Jan · 8–10 am" */
export const slotLabel = (start: string, locale: Lang) =>
  `${slotDay(start, locale)} · ${slotTime(start)}`;

/** "249.50" → 24950 paise; null when it is not a price. */
export function parseRupees(s: string): number | null {
  const t = s.replace(/[,\s₹]/g, '');
  return /^\d{1,7}(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
}
