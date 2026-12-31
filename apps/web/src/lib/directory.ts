import type {
  DirectoryCity,
  DirectoryDetail,
  DirectoryGroup,
  DirectoryItem,
  DirectoryResults,
  DirectorySummary,
} from '@nextzen/shared';
import type { Locale, MessageKey } from '@nextzen/i18n';
import type { JsonLdObject } from './seo';
import { webServerHeaders } from './web-server.ts';

/** `null` = not found; throws when the API cannot be reached, so pages can say so. */
async function get<T>(path: string, revalidate: number): Promise<T | null> {
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/directory${path}`, {
    headers: webServerHeaders(),
    ...(revalidate ? { next: { revalidate } } : { cache: 'no-store' as const }),
    signal: AbortSignal.timeout(5000),
  });
  if (res.ok) return (await res.json()) as T;
  if (res.status === 404 || res.status === 400) return null;
  throw new Error(`Directory API ${res.status}`);
}

const seg = encodeURIComponent;
export const getDirectoryCities = () => get<DirectoryCity[]>('', 300);
export const getDirectorySummary = (city: string) => get<DirectorySummary>(`/${seg(city)}`, 300);
export const getListing = (city: string, id: string) =>
  get<DirectoryDetail>(`/${seg(city)}/listings/${seg(id)}`, 300);

export interface DirectorySearch {
  q?: string;
  category?: string;
  area?: string;
  near?: string;
  page?: number;
}

export function searchDirectory(city: string, s: DirectorySearch) {
  // Searches near someone's own position are never cached.
  return get<DirectoryResults>(`/${seg(city)}/listings?${toParams(s)}`, s.near ? 0 : 300);
}

function toParams(s: DirectorySearch): URLSearchParams {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(s)) if (v && !(k === 'page' && v === 1)) p.set(k, String(v));
  return p;
}

/** Website address of a search: the category is part of the path, the rest are query values. */
export function directoryHref(city: string, { category, ...rest }: DirectorySearch = {}): string {
  const query = toParams(rest).toString();
  return `/city/${city}${category ? `/${category}` : ''}${query ? `?${query}` : ''}`;
}

export type SearchParams = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim();

export function parseSearch(p: SearchParams): DirectorySearch {
  const page = Number(one(p.page));
  return {
    q: one(p.q)?.slice(0, 80) || undefined,
    area: one(p.area)?.slice(0, 60) || undefined,
    near: one(p.near) || undefined,
    page: Number.isInteger(page) && page > 0 && page <= 500 ? page : 1,
  };
}

export const isListingId = (s: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);

export const localName = (x: { nameEn: string; nameHi: string }, locale: Locale) =>
  locale === 'hi' ? x.nameHi : x.nameEn;

/** Address line without repeating the area when the address already has it. */
export function addressLine(i: DirectoryItem, locale: Locale): string {
  const area = locale === 'hi' ? i.areaHi : i.areaEn;
  const known = i.address?.toLowerCase().includes((i.areaEn ?? '').toLowerCase());
  const pincode = i.pincode && !i.address?.includes(i.pincode) ? i.pincode : null;
  return [i.address, known ? null : area, pincode].filter(Boolean).join(', ');
}

/** Opens the phone's map app, or Google Maps in a browser. */
export const directionsUrl = (
  i: Pick<DirectoryItem, 'name' | 'address' | 'lat' | 'lng'>,
  city: string,
) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    i.lat !== null && i.lng !== null
      ? `${i.lat},${i.lng}`
      : [i.name, i.address, city, 'Bihar'].filter(Boolean).join(', '),
  )}`;

export const GROUP_LABELS: Record<DirectoryGroup, MessageKey> = {
  shop: 'directory.groupShop',
  food: 'directory.groupFood',
  health: 'directory.groupHealth',
  travel: 'directory.groupTravel',
  vehicles: 'directory.groupVehicles',
  services: 'directory.groupServices',
  money: 'directory.groupMoney',
  education: 'directory.groupEducation',
  public: 'directory.groupPublic',
};

const PROVIDERS: Record<string, string> = { meta: 'Meta', DAC: 'DAC Group' };
export const providerName = (p: string) => PROVIDERS[p] ?? p;

const SCHEMA_TYPES: Record<string, string> = {
  grocery: 'GroceryStore',
  'medical-shops': 'Pharmacy',
  doctors: 'MedicalClinic',
  hospitals: 'Hospital',
  dentists: 'Dentist',
  'eye-care': 'MedicalBusiness',
  labs: 'MedicalBusiness',
  'travel-taxi': 'TravelAgency',
  hotels: 'LodgingBusiness',
  restaurants: 'Restaurant',
  'sweets-bakery': 'Bakery',
  clothing: 'ClothingStore',
  footwear: 'ShoeStore',
  jewellery: 'JewelryStore',
  mobiles: 'MobilePhoneStore',
  electronics: 'ElectronicsStore',
  'furniture-home': 'FurnitureStore',
  'hardware-building': 'HardwareStore',
  'books-stationery': 'BookStore',
  'malls-stores': 'Store',
  'vehicle-showrooms': 'AutoDealer',
  'vehicle-repair': 'AutoRepair',
  'petrol-pumps': 'GasStation',
  beauty: 'BeautySalon',
  'banks-atm': 'BankOrCreditUnion',
  'finance-insurance': 'FinancialService',
  schools: 'School',
  colleges: 'CollegeOrUniversity',
  coaching: 'EducationalOrganization',
  transport: 'Place',
  worship: 'PlaceOfWorship',
  places: 'Place',
  government: 'GovernmentOffice',
};

export function listingJsonLd(
  i: DirectoryItem & { website?: string | null },
  city: string,
  url: string,
): JsonLdObject {
  return {
    '@type': SCHEMA_TYPES[i.category.slug] ?? 'LocalBusiness',
    name: i.name,
    url,
    ...(i.phone ? { telephone: i.phone } : {}),
    ...(i.website ? { sameAs: [i.website] } : {}),
    address: {
      '@type': 'PostalAddress',
      ...(i.address ? { streetAddress: i.address } : {}),
      addressLocality: city,
      addressRegion: 'Bihar',
      ...(i.pincode ? { postalCode: i.pincode } : {}),
      addressCountry: 'IN',
    },
    ...(i.lat !== null && i.lng !== null
      ? { geo: { '@type': 'GeoCoordinates', latitude: i.lat, longitude: i.lng } }
      : {}),
  };
}
