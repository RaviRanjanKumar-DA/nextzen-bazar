import { cookies } from 'next/headers';
import { DEFAULT_LOCALE, type Locale } from '@nextzen/i18n';
import { LOCALE_COOKIE } from './auth-utils';

/** Saved choice, else Hindi (Bihar pilot: Hindi first even on phones set to English). */
export async function getLocale(): Promise<Locale> {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  return c === 'hi' || c === 'en' ? c : DEFAULT_LOCALE;
}
