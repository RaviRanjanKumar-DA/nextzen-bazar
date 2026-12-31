import { z } from 'zod';

// Coupons, returns and partner accounts: shared by API, web and mobile. Money is integer paise.

const uuid = z.string().uuid();
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);
const reason = z.string().trim().min(3, 'Please give a reason').max(255);

// ───────────── Coupons ─────────────

export const couponCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9]{3,20}$/, 'Use 3 to 20 letters and numbers');

/** Why a coupon gives nothing for this cart. */
export type CouponProblem =
  | 'unknown' // no such code, switched off, not started or over
  | 'min_order'
  | 'used' // by this customer, as often as allowed
  | 'used_up' // by everyone together
  | 'first_order';

export interface CouponRule {
  kind: 'percent' | 'flat';
  value: number; // percent, or paise
  maxDiscountPaise: number | null; // limit for percent coupons
}
export interface CouponView extends CouponRule {
  code: string;
  titleEn: string;
  titleHi: string;
  minOrderPaise: number;
  firstOrderOnly: boolean;
  endsAt: string | null;
}
export interface AppliedCoupon {
  code: string;
  titleEn: string;
  titleHi: string;
  problem: CouponProblem | null;
  minOrderPaise: number;
}

/** Whole rupees, and at least ₹1 of the items is always left to pay. */
export function couponDiscount(c: CouponRule, subtotalPaise: number): number {
  const raw =
    c.kind === 'percent'
      ? Math.min((subtotalPaise * c.value) / 100, c.maxDiscountPaise ?? Infinity)
      : c.value;
  return Math.max(0, Math.floor(Math.min(raw, subtotalPaise - 100) / 100) * 100);
}

/** Shares `amount` out in proportion to `weights`. Adds up exactly; no share is above its weight. */
export function splitAmount(amount: number, weights: number[]): number[] {
  const total = weights.reduce((n, w) => n + w, 0);
  let seen = 0;
  let given = 0;
  return weights.map((w) => {
    seen += w;
    const upTo = total ? Math.floor((amount * seen) / total) : 0;
    const share = upTo - given;
    given = upTo;
    return share;
  });
}

const couponBase = z
  .object({
    code: couponCodeSchema,
    titleEn: z.string().trim().min(3).max(100),
    titleHi: z.string().trim().min(3).max(100),
    kind: z.enum(['percent', 'flat']),
    value: z.number().int().min(1).max(1_000_000),
    maxDiscountPaise: z.number().int().min(100).max(1_000_000).nullable().default(null),
    minOrderPaise: z.number().int().min(0).max(100_000_000).default(0),
    startsAt: z.string().datetime().nullable().default(null),
    endsAt: z.string().datetime().nullable().default(null),
    maxUses: z.number().int().min(1).max(1_000_000).nullable().default(null),
    perCustomer: z.number().int().min(1).max(100).default(1),
    firstOrderOnly: z.boolean().default(false),
    isPublic: z.boolean().default(true), // shown to everyone at checkout
    isActive: z.boolean().default(true),
  })
  .strict();
export const couponInputSchema = couponBase
  .refine((c) => c.kind === 'flat' || c.value <= 90, {
    message: 'At most 90 percent',
    path: ['value'],
  })
  .refine((c) => c.kind === 'flat' || c.maxDiscountPaise, {
    message: 'Set the highest discount for a percent coupon',
    path: ['maxDiscountPaise'],
  })
  .refine((c) => !c.startsAt || !c.endsAt || c.startsAt < c.endsAt, {
    message: 'The end must be after the start',
    path: ['endsAt'],
  });
export type CouponInput = z.input<typeof couponInputSchema>;
export type CouponData = z.output<typeof couponInputSchema>;
export interface AdminCoupon extends CouponData {
  id: string;
  uses: number;
  givenPaise: number; // discount given on orders that were not cancelled
}

// ───────────── Returns ─────────────

export const RETURN_REASONS = [
  'damaged',
  'wrong_item',
  'not_as_shown',
  'expired',
  'changed_mind',
] as const;
export type ReturnReason = (typeof RETURN_REASONS)[number];
export type ReturnStatus = 'requested' | 'approved' | 'rejected' | 'cancelled' | 'completed';
export const RETURN_STATUSES = [
  'requested',
  'approved',
  'rejected',
  'cancelled',
  'completed',
] as const satisfies readonly ReturnStatus[];
export const OPEN_RETURN: readonly ReturnStatus[] = ['requested', 'approved'];

/** Until when a delivered order can be sent back. */
export const returnUntil = (deliveredAt: Date, days: number) =>
  new Date(deliveredAt.getTime() + days * 86_400_000);

export const returnRequestSchema = z
  .object({
    reason: z.enum(RETURN_REASONS),
    note: optText(300),
    items: z
      .array(z.object({ itemId: uuid, qty: z.number().int().min(1).max(100) }).strict())
      .min(1, 'Choose what you want to return')
      .max(50)
      .refine((i) => new Set(i.map((x) => x.itemId)).size === i.length, 'Chosen twice'),
  })
  .strict();
export type ReturnRequestInput = z.input<typeof returnRequestSchema>;
export type ReturnRequestData = z.output<typeof returnRequestSchema>;

const restock = z.boolean().default(false); // the items can be sold again
export const vendorReturnUpdateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('approved') }).strict(),
  z.object({ status: z.literal('rejected'), reason }).strict(),
  z
    .object({
      status: z.literal('completed'),
      code: z
        .string()
        .trim()
        .regex(/^\d{4}$/, 'Enter the 4-digit return code from the customer'),
      restock,
    })
    .strict(),
]);
export type VendorReturnUpdate = z.output<typeof vendorReturnUpdateSchema>;
/** Staff can also overrule a shop that said no, or close a return without the code. */
export const adminReturnUpdateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('approved'), reason }).strict(),
  z.object({ status: z.literal('rejected'), reason }).strict(),
  z.object({ status: z.literal('completed'), reason, restock }).strict(),
]);
export type AdminReturnUpdate = z.output<typeof adminReturnUpdateSchema>;

export const returnListSchema = z.object({
  group: z.enum(['open', 'done', 'all']).default('open'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type ReturnListQuery = z.output<typeof returnListSchema>;

export interface ReturnView {
  id: string;
  status: ReturnStatus;
  reason: ReturnReason;
  note: string | null;
  statusReason: string | null;
  refundPaise: number;
  items: { name: string; variantLabel: string; qty: number }[];
  createdAt: string;
  closedAt: string | null;
  returnCode: string | null; // customer view only, once approved
}
/** For shops and staff, who see returns apart from the order. */
export interface ReturnJob extends ReturnView {
  orderId: string;
  orderNumber: string;
  shopName: string;
  shopPhone: string | null; // staff only
  paidOnline: boolean; // then we send the money back, not the shop
  customer: { name: string; phone: string; address: string }; // address while it is open
}

// ───────────── Partner accounts ─────────────

/**
 * Shops and workers collect cash themselves, so they owe us the commission. For orders paid online
 * we have the money and owe it to the shop. Coupon discounts are always ours to pay. Every rupee either way is one line; the balance is their sum.
 */
export const LEDGER_KINDS = [
  'sale',
  'commission',
  'coupon',
  'refund',
  'received',
  'paid_out',
  'adjustment',
] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];
export const PARTNER_TYPES = ['vendor', 'provider'] as const;
export type PartnerType = (typeof PARTNER_TYPES)[number];

export const upiSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{2,60}@[a-z][a-z0-9.-]{1,40}$/, 'Enter a UPI ID like name@bank');
export const partnerUpiSchema = z.object({ upiId: upiSchema }).strict();

export interface LedgerLine {
  id: string;
  kind: LedgerKind;
  amountPaise: number; // plus = we owe the partner more
  ref: string | null; // order or booking number, or the bank reference
  note: string | null;
  createdAt: string;
}
export interface PartnerAccount {
  balancePaise: number; // plus = we owe the partner; minus = the partner owes us
  upiId: string | null; // where we send the partner's money
  payTo: { upiId: string; name: string } | null; // where the partner pays us
  lines: LedgerLine[];
  total: number;
  page: number;
  pageSize: number;
}
export interface PartnerBalance {
  type: PartnerType;
  id: string;
  name: string;
  phone: string;
  city: string;
  upiId: string | null;
  balancePaise: number;
}

export const accountPageSchema = z.object({ page: z.coerce.number().int().min(1).default(1) });
export const accountListSchema = z.object({
  type: z.enum(PARTNER_TYPES).default('vendor'),
  q: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type AccountListQuery = z.output<typeof accountListSchema>;

const entry = {
  requestId: uuid, // made once per form; sending it twice never books the money twice
  note: optText(200),
};
const rupees = z.number().int().min(100, 'At least ₹1').max(100_000_000);
export const ledgerEntrySchema = z.discriminatedUnion('kind', [
  z
    .object({
      ...entry,
      kind: z.enum(['received', 'paid_out']),
      amountPaise: rupees,
      reference: z.string().trim().min(3, 'Write the UPI or bank reference, or “cash”').max(60),
    })
    .strict(),
  z
    .object({
      ...entry,
      kind: z.literal('adjustment'),
      amountPaise: z
        .number()
        .int()
        .min(-100_000_000)
        .max(100_000_000)
        .refine((n) => n !== 0, 'Enter an amount'),
      note: z.string().trim().min(3, 'Say what it is for').max(200),
    })
    .strict(),
]);
export type LedgerEntryInput = z.input<typeof ledgerEntrySchema>;
export type LedgerEntryData = z.output<typeof ledgerEntrySchema>;

export const accountSettingsSchema = z
  .object({ upiId: z.union([z.literal(''), upiSchema]), upiName: z.string().trim().max(60) })
  .strict();
export type AccountSettings = z.output<typeof accountSettingsSchema>;

/** Opens any UPI app with the amount filled in. */
export const upiLink = (upiId: string, name: string, paise: number, note: string) =>
  `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(name)}` +
  `&am=${(paise / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}`;
