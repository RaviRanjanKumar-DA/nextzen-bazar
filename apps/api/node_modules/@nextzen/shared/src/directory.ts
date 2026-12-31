import { z } from 'zod';
import { phoneSchema } from './auth.js';
import { pincodeSchema } from './shop.js';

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
  lat: number | null; // null: the owner did not share the location
  lng: number | null;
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

// ───────────── Free listings added by owners ─────────────

export const MAX_OWN_LISTINGS = 5;

/** A free place in the city search. It is not an application to sell (see vendorProfileSchema). */
export const ownListingSchema = z
  .object({
    name: z.string().trim().min(3, 'Enter the name of the shop or service').max(120),
    city: z.string().regex(/^[a-z0-9-]{2,60}$/),
    category: z.string().min(1, 'Choose a type').max(40),
    area: z.string().trim().max(60).optional(),
    address: z.string().trim().min(8, 'Enter the full address').max(250),
    pincode: pincodeSchema,
    phone: phoneSchema,
    location: z
      .object({ lat: z.number().min(6).max(38), lng: z.number().min(68).max(98) })
      .nullable()
      .default(null),
    /** "It is mine, or I may list it, and the phone number may be public." */
    confirmed: z.literal(true, {
      errorMap: () => ({ message: 'Please confirm that this can be shown publicly' }),
    }),
  })
  .strict();
export type OwnListingInput = z.input<typeof ownListingSchema>;
export type OwnListing = z.output<typeof ownListingSchema>;

export const DIRECTORY_STATUSES = ['pending', 'published', 'rejected', 'hidden', 'review'] as const;
export type DirectoryStatus = (typeof DIRECTORY_STATUSES)[number];

export interface OwnListingView extends DirectoryItem {
  city: { slug: string; nameEn: string; nameHi: string };
  status: DirectoryStatus;
  statusReason: string | null;
  createdAt: string;
}

export interface OwnListingOptions {
  cities: {
    slug: string;
    nameEn: string;
    nameHi: string;
    areas: { nameEn: string; nameHi: string }[];
  }[];
  categories: DirectoryCategoryInfo[];
}

export const directoryAdminQuerySchema = z.object({
  status: z.enum(DIRECTORY_STATUSES).default('pending'),
  city: z.string().max(60).optional(),
  q: z.string().trim().max(80).optional(),
  page: z.coerce.number().int().min(1).max(1000).default(1),
});
export type DirectoryAdminQuery = z.infer<typeof directoryAdminQuerySchema>;

/** `seen` is the updatedAt staff were looking at, so a later edit is never approved unread. */
const seen = z.string().datetime();
const why = z.string().trim().min(3, 'Give a short reason').max(255);
export const directoryDecisionSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('published'), seen }).strict(),
  z.object({ status: z.literal('rejected'), seen, reason: why }).strict(),
  z.object({ status: z.literal('hidden'), seen, reason: why }).strict(),
]);
export type DirectoryDecision = z.infer<typeof directoryDecisionSchema>;

export interface AdminListingView extends OwnListingView {
  source: string;
  updatedAt: string;
  submittedBy: { name: string | null; phone: string | null } | null;
  /** Public listings with the same phone or a close name: maybe the same place. */
  similar: {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    updatedAt: string;
  }[];
}
