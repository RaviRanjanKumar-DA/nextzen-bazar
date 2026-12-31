import { z } from 'zod';

/** City directory: find a shop, service or public place by name, category or area. */

export const DIRECTORY_GROUPS = [
  'shop',
  'food',
  'health',
  'travel',
  'vehicles',
  'services',
  'money',
  'education',
  'public',
] as const;
export type DirectoryGroup = (typeof DIRECTORY_GROUPS)[number];

export const DIRECTORY_PAGE_SIZE = 24;

/** "26.803,84.503" → coordinates, only inside India's bounding box. */
const near = z
  .string()
  .regex(/^\d{1,2}(\.\d+)?,\d{2,3}(\.\d+)?$/)
  .transform((s) => {
    const [lat, lng] = s.split(',').map(Number) as [number, number];
    return { lat, lng };
  })
  .refine((p) => p.lat > 6 && p.lat < 38 && p.lng > 68 && p.lng < 98, 'Outside India');

export const directoryQuerySchema = z.object({
  q: z.string().trim().max(80).optional(),
  category: z.string().max(40).optional(),
  area: z.string().max(60).optional(),
  near: near.optional(),
  page: z.coerce.number().int().min(1).max(500).default(1),
});
export type DirectoryQuery = z.infer<typeof directoryQuerySchema>;

export interface DirectoryCity {
  slug: string;
  nameEn: string;
  nameHi: string;
  total: number;
}

export interface DirectoryCategoryInfo {
  slug: string;
  group: DirectoryGroup;
  module: string | null;
  icon: string;
  nameEn: string;
  nameHi: string;
}

export interface DirectorySummary extends DirectoryCity {
  categories: (DirectoryCategoryInfo & { count: number })[];
  areas: { nameEn: string; nameHi: string; count: number }[];
}

export interface DirectoryItem {
  id: string;
  name: string;
  category: DirectoryCategoryInfo;
  address: string | null;
  areaEn: string | null;
  areaHi: string | null;
  pincode: string | null;
  phone: string | null; // E.164
  lat: number;
  lng: number;
  distanceKm: number | null; // only when the search has "near"
}

export interface DirectoryDetail extends DirectoryItem {
  website: string | null;
  city: { slug: string; nameEn: string; nameHi: string };
  /** Where the record came from; must be shown with it. */
  source: { dataset: string; provider: string; license: string; updatedAt: string | null };
}

export interface DirectoryResults {
  items: DirectoryItem[];
  total: number;
  page: number;
  pages: number;
  /** True when nothing matched exactly and these are close spellings. */
  fuzzy: boolean;
}
