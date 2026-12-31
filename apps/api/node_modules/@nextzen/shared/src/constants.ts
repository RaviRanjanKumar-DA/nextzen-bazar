/** Brand + platform constants shared by web, mobile and API. */
export const APP_NAME = 'NextZen Bazar';
export const SUPPORT_PHONE = '8851015209';
/** Legal entity (sole proprietor) shown in footer and invoices. */
export const LEGAL_NAME = 'Ravi Kumar';
export const DEFAULT_LOCALE = 'hi' as const;
export const SUPPORTED_LOCALES = ['hi', 'en'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

/** All dates are stored in UTC and shown in IST. */
export const DISPLAY_TIMEZONE = 'Asia/Kolkata';

/** User roles (RBAC). */
export const ROLES = [
  'super_admin',
  'admin',
  'manager',
  'executive',
  'support',
  'agent',
  'vendor',
  'service_provider',
  'customer',
] as const;
export type Role = (typeof ROLES)[number];

/** Business modules. Each can be switched on/off per city by admin. */
export const MODULES = [
  'shop',
  'home_services',
  'health',
  'property',
  'rental',
  'travel',
  'govt',
  'garden',
] as const;
export type ModuleKey = (typeof MODULES)[number];

/** Bihar pilot: modules switched on at launch. */
export const PILOT_MODULES: readonly ModuleKey[] = ['shop', 'home_services'];
