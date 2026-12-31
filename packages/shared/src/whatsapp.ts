import { z } from 'zod';
import type { AlertEvent } from './alerts.js';

// Login codes and important news through WhatsApp (Meta's Cloud API). Each message costs money,
// so only news that somebody waits for goes there; everything is always in the list on the site.

export const WHATSAPP_EVENTS = [
  'order_accepted',
  'order_rejected',
  'order_out',
  'order_cancelled',
  'refund_sent',
  'booking_assigned',
  'booking_on_the_way',
  'booking_cancelled',
  'booking_no_worker',
  'shop_order',
  'shop_order_cancelled',
  'job_assigned',
  'job_cancelled',
] as const satisfies readonly AlertEvent[];
export type WhatsappEvent = (typeof WHATSAPP_EVENTS)[number];

/** How the site can send a login code now. `test`: development only, always 123456. */
export type LoginBy = 'whatsapp' | 'sms' | 'test' | 'none';

const metaId = z
  .string()
  .trim()
  .regex(/^\d{8,20}$/, 'Copy the number from Meta: only digits');
export const whatsappUpdateSchema = z
  .object({
    phoneNumberId: metaId,
    businessAccountId: metaId,
    token: z
      .string()
      .trim()
      .min(50, 'This token looks too short')
      .max(1000)
      .regex(/^\S+$/, 'A token has no spaces')
      .optional(),
    codes: z.boolean(),
    alerts: z.boolean(),
  })
  .strict();
export type WhatsappUpdate = z.infer<typeof whatsappUpdateSchema>;

/** `missing`: not sent to Meta yet. */
export type TemplateState = 'approved' | 'pending' | 'rejected' | 'missing';
export interface WhatsappStatus {
  phoneNumberId: string;
  businessAccountId: string;
  tokenLast4: string | null;
  codes: boolean;
  alerts: boolean;
  templates: { name: 'login_code' | WhatsappEvent; locale: 'hi' | 'en'; state: TemplateState }[];
  codesReady: boolean; // on, connected and approved
  problem: string | null; // what Meta answered last, if it was an error
}
