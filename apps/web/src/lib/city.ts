import { cookies } from 'next/headers';
import { LAUNCH_CITIES, type CityModules, type SiteInfo } from '@nextzen/shared';
import { CITY_COOKIE } from './shop-utils';

/** Live cities from the API; the launch cities (nothing switched on yet) when it cannot be reached. */
export const liveCities = (site: SiteInfo | null): CityModules[] =>
  site?.cities.length ? site.cities : LAUNCH_CITIES.map((c) => ({ ...c, modules: [] }));

/** The visitor's city: their saved choice while it is live, else the first one. */
export async function getCity(site: SiteInfo | null): Promise<CityModules> {
  const saved = (await cookies()).get(CITY_COOKIE)?.value;
  const cities = liveCities(site);
  return cities.find((c) => c.slug === saved) ?? cities[0]!;
}
