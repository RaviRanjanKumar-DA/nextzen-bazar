import { z } from 'zod';

// Alerts about orders, bookings and applications: a list on the site, and a push to the phone.
// The words live in the i18n package as `alerts.<event>`.

export const ALERT_EVENTS = [
  'new_login',
  // customer
  'order_accepted',
  'order_rejected',
  'order_out',
  'order_delivered',
  'order_cancelled',
  'order_unpaid',
  'refund_sent',
  'return_approved',
  'return_rejected',
  'return_completed',
  'booking_assigned',
  'booking_on_the_way',
  'booking_started',
  'booking_completed',
  'booking_cancelled',
  'booking_waiting',
  'booking_no_worker',
  // shop
  'shop_order',
  'shop_order_cancelled',
  'shop_return',
  'shop_approved',
  'shop_rejected',
  'shop_suspended',
  // worker
  'job_new',
  'job_assigned',
  'job_cancelled',
  'work_approved',
  'work_rejected',
  'work_suspended',
  'work_photo',
  // staff
  'staff_shop',
  'staff_worker',
  'staff_photo',
  'staff_refund',
] as const;
export type AlertEvent = (typeof ALERT_EVENTS)[number];

export interface AlertView {
  id: string;
  event: AlertEvent;
  vars: Record<string, string>;
  path: string; // page on the site to open
  createdAt: string;
  isNew: boolean;
}

/** Push services of the browsers. We send to no other address, whatever a browser claims. */
const PUSH_HOSTS =
  /^(fcm\.googleapis\.com|web\.push\.apple\.com|([a-z0-9-]+\.)+(push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com))$/;
export function isPushAddress(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.port && !u.username && PUSH_HOSTS.test(u.hostname);
  } catch {
    return false;
  }
}
/** What PushSubscription.toJSON() gives, plus the language of this browser. */
export const pushDeviceSchema = z.object({
  endpoint: z.string().max(1024).refine(isPushAddress, 'This browser is not supported'),
  keys: z.object({
    p256dh: z.string().regex(/^[\w-]{80,100}=*$/),
    auth: z.string().regex(/^[\w-]{20,30}=*$/),
  }),
  locale: z.enum(['hi', 'en']),
});
export type PushDevice = z.infer<typeof pushDeviceSchema>;
export const pushRemoveSchema = z.object({ endpoint: z.string().max(1024) }).strict();
