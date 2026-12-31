'use client';

import type { CityModules } from '@nextzen/shared';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { CITY_COOKIE, cityName } from '@/lib/shop-utils';
import { cn } from '@/lib/utils';
import { useI18n } from './i18n-provider';

type City = { city: CityModules; cities: CityModules[]; setCity: (slug: string) => void };
const Ctx = createContext<City | null>(null);

export function CityProvider({
  city,
  cities,
  children,
}: {
  city: CityModules;
  cities: CityModules[];
  children: ReactNode;
}) {
  const router = useRouter();
  const value = useMemo<City>(
    () => ({
      city,
      cities,
      setCity: (slug) => {
        document.cookie = `${CITY_COOKIE}=${slug}; path=/; max-age=31536000; samesite=lax`;
        router.refresh();
      },
    }),
    [city, cities, router],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCity(): City {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCity outside CityProvider');
  return v;
}

export function CityPicker({ className }: { className?: string }) {
  const { t, locale } = useI18n();
  const { city, cities, setCity } = useCity();
  return (
    <label className={cn('flex items-center gap-1 text-sm font-semibold', className)}>
      <span aria-hidden>📍</span>
      <span className="sr-only">{t('shop.city')}</span>
      <select
        value={city.slug}
        onChange={(e) => setCity(e.target.value)}
        className="min-h-9 cursor-pointer rounded-md bg-transparent pr-1 text-text"
      >
        {cities.map((c) => (
          <option key={c.slug} value={c.slug} className="bg-surface text-text">
            {cityName(c, locale)}
          </option>
        ))}
      </select>
    </label>
  );
}
