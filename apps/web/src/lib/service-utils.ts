// Pure home-service helpers, used by server and browser code and by node:test.
import type { createTranslator, Locale } from '@nextzen/i18n';

type T = ReturnType<typeof createTranslator>;
const IST = 'Asia/Kolkata';
const tag = (locale: Locale) => (locale === 'hi' ? 'hi-IN' : 'en-IN');

/** 90 → "1 h 30 min" in the reader's language. */
export function duration(t: T, minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return t('services.mins', { m });
  return m ? t('services.hoursMinutes', { h, m }) : t('services.hours', { h });
}

/** "Mon, 4 Jan" (IST). */
export const slotDay = (start: string, locale: Locale) =>
  new Intl.DateTimeFormat(tag(locale), {
    timeZone: IST,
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

/** What someone picked on the price list, kept in the browser tab until the booking is made. */
export type Picks = Record<string, number>;
const key = (slug: string) => `nz_book_${slug}`;
export function readPicks(slug: string): Picks {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(key(slug)) ?? '{}');
    if (!raw || typeof raw !== 'object') return {};
    return Object.fromEntries(
      Object.entries(raw).filter(([, n]) => Number.isInteger(n) && (n as number) > 0),
    ) as Picks;
  } catch {
    return {};
  }
}
export function savePicks(slug: string, p: Picks | null): void {
  try {
    if (p) sessionStorage.setItem(key(slug), JSON.stringify(p));
    else sessionStorage.removeItem(key(slug));
  } catch {
    // private mode: the picks are lost on reload, nothing worse
  }
}
