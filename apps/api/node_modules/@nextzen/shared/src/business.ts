import { z } from 'zod';
import { normalizeIndianMobile } from './auth.js';
import { LEGAL_NAME, SUPPORT_PHONE } from './constants.js';

// ───────────── Support hours ─────────────

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Pick a time');

/** Days 0 = Sunday … 6 = Saturday; times in IST, "HH:MM" 24-hour. Close before open = past midnight. */
export const supportHoursSchema = z
  .object({
    days: z.array(z.number().int().min(0).max(6)).min(1, 'Pick at least one day').max(7),
    open: hhmm,
    close: hhmm,
  })
  .refine((h) => h.open !== h.close, {
    message: 'Open and close times must differ',
    path: ['close'],
  })
  .transform((h) => ({ ...h, days: [...new Set(h.days)].sort((a, b) => a - b) }));
export type SupportHours = z.output<typeof supportHoursSchema>;

const DAY = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  hi: ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'],
};

function formatTime(t: string, locale: 'hi' | 'en'): string {
  const [h, m] = t.split(':').map(Number) as [number, number];
  const h12 = h % 12 || 12;
  const clock = `${h12}:${String(m).padStart(2, '0')}`;
  if (locale === 'en') return `${clock} ${h < 12 ? 'am' : 'pm'}`;
  const part = h < 4 ? 'रात' : h < 12 ? 'सुबह' : h < 16 ? 'दोपहर' : h < 20 ? 'शाम' : 'रात';
  return `${part} ${clock}`;
}

/** "Mon–Sat" / "Mon, Wed, Fri" / "Every day". Days are sorted 0–6. */
export function formatDays(days: number[], locale: 'hi' | 'en'): string {
  const names = DAY[locale];
  if (days.length === 7) return locale === 'hi' ? 'हर दिन' : 'Every day';
  // Week shown Monday-first, so Mon–Sun reads naturally.
  const order = [...days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const runs: number[][] = [];
  for (const d of order) {
    const last = runs.at(-1);
    if (last && (last.at(-1)! + 1) % 7 === d) last.push(d);
    else runs.push([d]);
  }
  return runs
    .map((r) =>
      r.length >= 3 ? `${names[r[0]!]}–${names[r.at(-1)!]}` : r.map((d) => names[d]).join(', '),
    )
    .join(', ');
}

/** "Mon–Sat, 9:00 am – 7:00 pm" */
export function formatSupportHours(h: SupportHours, locale: 'hi' | 'en'): string {
  return `${formatDays(h.days, locale)}, ${formatTime(h.open, locale)} – ${formatTime(h.close, locale)}`;
}

/** Is support open at this instant (checked in IST)? */
export function isOpenNow(h: SupportHours, now: Date = new Date()): boolean {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const day = ist.getUTCDay();
  const mins = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const open = toMin(h.open);
  const close = toMin(h.close);
  if (close > open) return h.days.includes(day) && mins >= open && mins < close;
  // Past midnight: today's evening part, or the early-morning tail of yesterday's shift.
  return (h.days.includes(day) && mins >= open) || (h.days.includes((day + 6) % 7) && mins < close);
}

// ───────────── Legal & grievance details ─────────────

const text = (max: number) => z.string().trim().max(max).default('');
const optPhone = z
  .string()
  .trim()
  .default('')
  .refine((v) => !v || normalizeIndianMobile(v) !== null, 'Enter a valid 10-digit Indian mobile')
  .transform((v) => (v ? (normalizeIndianMobile(v) ?? v) : ''));
const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

/**
 * Seller details and grievance officer, as Indian e-commerce rules ask platforms to show
 * (Consumer Protection (E-Commerce) Rules 2020, IT Rules 2021).
 */
export const legalSettingsSchema = z
  .object({
    legalName: text(120),
    businessType: text(60),
    address: text(300),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .default('')
      .refine((v) => !v || GSTIN.test(v), 'Enter a valid 15-character GSTIN'),
    udyam: text(30),
    fssai: text(20),
    jurisdiction: text(80),
    grievance: z
      .object({
        name: text(80),
        designation: text(80),
        phone: optPhone,
        email: z.union([z.string().trim().email().max(120), z.literal('')]).default(''),
        hours: text(120),
      })
      .strict()
      .default({}),
  })
  .strict();
export type LegalSettings = z.output<typeof legalSettingsSchema>;

export const LEGAL_DEFAULTS: LegalSettings = {
  legalName: LEGAL_NAME,
  businessType: 'Sole proprietorship',
  address: 'Patna, Bihar, India',
  gstin: '',
  udyam: '',
  fssai: '',
  jurisdiction: 'Patna, Bihar',
  grievance: {
    name: LEGAL_NAME,
    designation: 'Grievance Officer',
    phone: `+91${SUPPORT_PHONE}`,
    email: '',
    hours: '',
  },
};
