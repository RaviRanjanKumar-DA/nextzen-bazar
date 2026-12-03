'use client';

import { createTranslator, type Locale } from '@nextzen/i18n';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useMemo, useTransition, type ReactNode } from 'react';
import { LOCALE_COOKIE } from '@/lib/auth-utils';

type I18n = {
  locale: Locale;
  t: ReturnType<typeof createTranslator>;
  setLocale: (l: Locale) => void;
  switching: boolean;
};
const Ctx = createContext<I18n | null>(null);

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  const router = useRouter();
  const [switching, start] = useTransition();
  const value = useMemo<I18n>(
    () => ({
      locale,
      t: createTranslator(locale),
      switching,
      setLocale: (l) => {
        document.cookie = `${LOCALE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
        start(() => router.refresh()); // server components re-render in the new language
      },
    }),
    [locale, switching, router],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error('useI18n outside I18nProvider');
  return v;
}
