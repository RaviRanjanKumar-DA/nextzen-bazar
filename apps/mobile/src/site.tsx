import AsyncStorage from '@react-native-async-storage/async-storage';
import { LAUNCH_CITIES, type CityModules, type SiteInfo } from '@nextzen/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { useSession } from './session';

const KEY = 'nz_city';
/** The website, for the few things the app hands over to it. */
export const SITE_URL = (
  process.env.EXPO_PUBLIC_SITE_URL || 'https://nextzen-bazar.vercel.app'
).replace(/\/+$/, '');

type Site = {
  site: SiteInfo | null;
  refresh: () => Promise<void>;
  city: CityModules;
  cities: CityModules[];
  setCity: (slug: string) => void;
};
const Ctx = createContext<Site | null>(null);

/** Live cities, contact details and maintenance: read at the start and when the app comes back. */
export function SiteProvider({ children }: { children: ReactNode }) {
  const { api } = useSession();
  const [site, setSite] = useState<SiteInfo | null>(null);
  const [saved, setSaved] = useState<string | null | undefined>(undefined);

  const refresh = useCallback(
    () =>
      api
        .get<SiteInfo>('/site', { auth: false })
        .then(setSite)
        .catch(() => undefined), // offline: the pages say so
    [api],
  );
  useEffect(() => {
    AsyncStorage.getItem(KEY).then(setSaved, () => setSaved(null));
    void refresh();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void refresh());
    return () => sub.remove();
  }, [refresh]);

  const value = useMemo<Site>(() => {
    const cities: CityModules[] = site?.cities.length
      ? site.cities
      : LAUNCH_CITIES.map((c) => ({ ...c, modules: [] }));
    return {
      site,
      refresh,
      cities,
      city: cities.find((c) => c.slug === saved) ?? cities[0]!,
      setCity: (slug) => {
        setSaved(slug);
        AsyncStorage.setItem(KEY, slug).catch(() => undefined);
      },
    };
  }, [site, saved, refresh]);
  if (saved === undefined) return null; // a few ms, so the wrong city never flashes
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSite(): Site {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSite outside SiteProvider');
  return v;
}
