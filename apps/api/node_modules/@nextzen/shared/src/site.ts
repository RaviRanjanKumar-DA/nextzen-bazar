import { z } from 'zod';
import { MODULES, type ModuleKey } from './constants.js';

/** Roles that count as staff (allowed in during maintenance, shown on the dashboard). */
export const STAFF_ROLES = ['super_admin', 'admin', 'manager', 'executive', 'support'] as const;
export const isStaff = (roles: readonly string[]) =>
  roles.some((r) => (STAFF_ROLES as readonly string[]).includes(r));

// ─── Policy & About pages ───

export const PAGE_SLUGS = [
  'about',
  'privacy',
  'terms',
  'refund',
  'shipping',
  'cancellation',
  'grievance',
  'disclaimer',
] as const;
export type PageSlug = (typeof PAGE_SLUGS)[number];
export const pageSlugSchema = z.enum(PAGE_SLUGS);

const pageLang = z.object({
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(10, 'Write a little more').max(30000),
});
export const pageContentSchema = z.object({ hi: pageLang, en: pageLang });
export type PageContent = z.infer<typeof pageContentSchema>;

export interface PublicPage extends PageContent {
  slug: PageSlug;
  isDraft: boolean; // still the starter text — not yet reviewed by the owner
  updatedAt: string | null;
}

// ─── Maintenance mode ───

export const maintenanceSchema = z.object({
  enabled: z.boolean(),
  message: z.object({
    hi: z.string().trim().max(300).default(''),
    en: z.string().trim().max(300).default(''),
  }),
});
export type MaintenanceSettings = z.infer<typeof maintenanceSchema>;

// ─── Modules by city ───

export const moduleKeySchema = z.enum(MODULES);
export const moduleFlagSchema = z.object({
  module: moduleKeySchema,
  cityId: z.string().uuid().nullable(), // null = default for every city
  enabled: z.boolean(),
});
export type ModuleFlagUpdate = z.infer<typeof moduleFlagSchema>;
export const cityActiveSchema = z.object({ isActive: z.boolean() });

export interface CityModules {
  slug: string;
  nameEn: string;
  nameHi: string;
  modules: ModuleKey[];
}

export interface AdminModules {
  modules: ModuleKey[];
  cities: {
    id: string;
    slug: string;
    nameEn: string;
    nameHi: string;
    state: string;
    isActive: boolean;
  }[];
  flags: { module: ModuleKey; cityId: string | null; enabled: boolean }[];
}

// ─── Dashboard ───

export interface DashboardStats {
  today: { newUsers: number; logins: number; date: string };
  users: { total: number; blocked: number; staff: number };
  staffWithout2fa: { id: string; name: string | null; phone: string | null; roles: string[] }[];
  maintenance: boolean;
  activeCities: number;
  recent: { id: string; action: string; createdAt: string; actorName: string | null }[];
}

/** UTC instant when the IST calendar day containing `d` starts (IST has no DST: +05:30). */
export function istStartOfDay(d: Date = new Date()): Date {
  const shifted = new Date(d.getTime() + 330 * 60_000);
  return new Date(
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - 330 * 60_000,
  );
}
