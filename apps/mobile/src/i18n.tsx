import { createTranslator, DEFAULT_LOCALE, type Locale } from '@nextzen/i18n';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getItem, setItem } from './lib/storage';

const KEY = 'nz_locale';
type I18n = {
  locale: Locale;
  t: ReturnType<typeof createTranslator>;
  setLocale: (l: Locale) => void;
};
const Ctx = createContext<I18n | null>(null);

/** Saved choice, else Hindi (Bihar pilot), same rule as the website. */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale | null>(null);
  useEffect(() => {
    void getItem(KEY).then((v) => setLocaleState(v === 'hi' || v === 'en' ? v : DEFAULT_LOCALE));
  }, []);
  const value = useMemo<I18n | null>(
    () =>
      locale && {
        locale,
        t: createTranslator(locale),
        setLocale: (l) => {
          setLocaleState(l);
          void setItem(KEY, l);
        },
      },
    [locale],
  );
  if (!value) return null; // a few ms while the saved language loads (splash screen still showing)
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside I18nProvider');
  return v;
}
