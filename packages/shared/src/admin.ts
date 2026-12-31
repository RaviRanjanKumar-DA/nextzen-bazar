import type { LoginBy } from './whatsapp.js';
import { z } from 'zod';
import { normalizeIndianMobile, phoneSchema } from './auth.js';
import { supportHoursSchema, type LegalSettings } from './business.js';
import type { CityModules, MaintenanceSettings } from './site.js';

// ───────────── Roles ─────────────

/** Built-in roles. Super Admin is the owner: it cannot be granted, removed or blocked through the app. */
export const SYSTEM_ROLES = [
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
export const SUPER_ADMIN = 'super_admin';

export const roleKeySchema = z
  .string()
  .regex(/^[a-z][a-z0-9_]{2,39}$/, 'Use 3–40 lowercase letters, digits or _');

export const roleCreateSchema = z
  .object({
    key: roleKeySchema.optional(), // made from the name when left out
    name: z.string().trim().min(2).max(80),
    description: z.string().trim().max(255).optional(),
    permissions: z.array(z.string().max(80)).max(200).default([]),
  })
  .strict();
export const roleUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(255).optional(),
    permissions: z.array(z.string().max(80)).max(200).optional(),
  })
  .strict();
export type RoleCreate = z.infer<typeof roleCreateSchema>;
export type RoleUpdate = z.infer<typeof roleUpdateSchema>;

export interface AdminRole {
  key: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
  userCount: number;
}
export interface PermissionInfo {
  key: string;
  description: string | null;
}

// ───────────── Contact & social links ─────────────

const httpsUrl = z
  .string()
  .trim()
  .max(300)
  .url('Enter a full link')
  .refine((u) => u.startsWith('https://'), 'Link must start with https://');
const optUrl = z.union([httpsUrl, z.literal('')]).optional();
const optMobile = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || normalizeIndianMobile(v) !== null, 'Enter a valid 10-digit Indian mobile')
  .transform((v) => (v ? (normalizeIndianMobile(v) ?? v) : ''));

/** Social networks shown as icons/links. "others" holds any extra link with its own label. */
export const SOCIAL_LINKS = [
  { key: 'instagram', label: 'Instagram' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'youtube', label: 'YouTube' },
  { key: 'x', label: 'X (Twitter)' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'telegram', label: 'Telegram' },
  { key: 'pinterest', label: 'Pinterest' },
  { key: 'threads', label: 'Threads' },
  { key: 'googleMaps', label: 'Google Maps' },
  { key: 'website', label: 'Website' },
] as const;
export type SocialKey = (typeof SOCIAL_LINKS)[number]['key'];

export const contactSettingsSchema = z
  .object({
    phone: optMobile,
    whatsapp: optMobile,
    email: z.union([z.string().trim().email().max(120), z.literal('')]).optional(),
    address: z.string().trim().max(300).optional(),
    hours: z.string().trim().max(120).optional(), // extra note, e.g. "Closed on Holi"
    schedule: supportHoursSchema.optional(),
    ...(Object.fromEntries(SOCIAL_LINKS.map((s) => [s.key, optUrl])) as Record<
      SocialKey,
      typeof optUrl
    >),
    others: z
      .array(z.object({ label: z.string().trim().min(1).max(40), url: httpsUrl }).strict())
      .max(10)
      .optional(),
  })
  .strict();
export type ContactSettings = z.output<typeof contactSettingsSchema>;

/** Public site info for web and app (footer, contact buttons). */
export interface SiteInfo {
  name: string;
  logoUrl: string;
  contact: ContactSettings;
  maintenance: MaintenanceSettings;
  legal: LegalSettings;
  cities: CityModules[]; // live cities and the modules switched on there
  loginBy: LoginBy;
}

/** Links for "Chat on WhatsApp" and "Call us". */
export function whatsappLink(e164: string, text?: string): string {
  const n = e164.replace(/\D/g, '');
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
export const telLink = (e164: string) => `tel:${e164}`;

// ───────────── AI provider keys ─────────────

export const AI_PROVIDERS = [
  { id: 'anthropic', name: 'Anthropic (Claude)' },
  { id: 'openai', name: 'OpenAI (ChatGPT)' },
  { id: 'google', name: 'Google (Gemini)' },
  { id: 'xai', name: 'xAI (Grok)' },
  { id: 'groq', name: 'Groq' },
  { id: 'mistral', name: 'Mistral' },
  { id: 'deepseek', name: 'DeepSeek' },
  { id: 'openrouter', name: 'OpenRouter' },
  { id: 'perplexity', name: 'Perplexity' },
  { id: 'custom', name: 'Other (OpenAI-compatible)' },
] as const;
export type AiProviderId = (typeof AI_PROVIDERS)[number]['id'];
export const aiProviderIdSchema = z.enum(
  AI_PROVIDERS.map((p) => p.id) as [AiProviderId, ...AiProviderId[]],
);

export const aiProviderUpdateSchema = z
  .object({
    apiKey: z
      .string()
      .trim()
      .min(8, 'Key looks too short')
      .max(500)
      .regex(/^\S+$/, 'Key must not contain spaces')
      .optional(),
    enabled: z.boolean().optional(),
    model: z.string().trim().max(100).optional(),
    baseUrl: optUrl,
    label: z.string().trim().max(60).optional(),
  })
  .strict();
export type AiProviderUpdate = z.infer<typeof aiProviderUpdateSchema>;

/** What the admin screen sees. The key itself is never sent back — only its last 4 characters. */
export interface AiProviderStatus {
  id: AiProviderId;
  name: string;
  hasKey: boolean;
  last4: string | null;
  enabled: boolean;
  model: string;
  baseUrl: string;
  label: string;
  updatedAt: string | null;
}

/** Add a staff member by phone before they have ever logged in. */
export const staffInviteSchema = z.object({
  phone: phoneSchema,
  name: z.string().trim().min(2).max(120).optional(),
  roles: z.array(roleKeySchema).min(1, 'Pick at least one role').max(10),
});
export type StaffInvite = z.infer<typeof staffInviteSchema>;
