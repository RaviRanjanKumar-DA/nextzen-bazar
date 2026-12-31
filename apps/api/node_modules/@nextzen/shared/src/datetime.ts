import { DISPLAY_TIMEZONE } from './constants.js';

/** Dates are stored in UTC and always shown in IST, in the user's language. */
const intlLocale = (locale: 'hi' | 'en') => (locale === 'hi' ? 'hi-IN' : 'en-IN');

export function formatDateIST(d: Date | string, locale: 'hi' | 'en' = 'en'): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: DISPLAY_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(d));
}

export function formatDateTimeIST(d: Date | string, locale: 'hi' | 'en' = 'en'): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: DISPLAY_TIMEZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(d));
}

/** "2026-12-03" for the IST calendar day of a UTC instant (for day filters and reports). */
export function istDateKey(d: Date | string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: DISPLAY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(d));
  return parts; // en-CA gives YYYY-MM-DD
}
