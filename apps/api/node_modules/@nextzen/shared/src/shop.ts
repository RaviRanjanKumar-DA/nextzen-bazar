import { z } from 'zod';
import { couponCodeSchema, type AppliedCoupon, type ReturnView } from './offers.js';
import type { RefundView } from './payments.js';
import { phoneSchema } from './auth.js';

// Shop module: shared by API, web and mobile. Money is integer paise everywhere.

/** Launch cities. The live list comes from /site; this is the fallback when the API is unreachable. */
export const LAUNCH_CITIES = [
  { slug: 'bettiah', nameEn: 'Bettiah', nameHi: 'बेतिया', pincode: '845438' },
  { slug: 'motihari', nameEn: 'Motihari', nameHi: 'मोतिहारी', pincode: '845401' },
] as const;

/** Starting categories, loaded by the seed. Admins can add, rename and hide categories later. */
export const SHOP_CATEGORIES = [
  { slug: 'grocery', nameEn: 'Grocery & staples', nameHi: 'किराना और राशन', icon: '🛒' },
  { slug: 'fruits-vegetables', nameEn: 'Fruits & vegetables', nameHi: 'फल और सब्ज़ी', icon: '🥬' },
  { slug: 'sweets-snacks', nameEn: 'Sweets & snacks', nameHi: 'मिठाई और नमकीन', icon: '🍬' },
  { slug: 'fashion', nameEn: 'Fashion', nameHi: 'कपड़े और फ़ैशन', icon: '👗' },
  { slug: 'footwear', nameEn: 'Footwear', nameHi: 'जूते-चप्पल', icon: '👟' },
  { slug: 'mobiles', nameEn: 'Mobiles & accessories', nameHi: 'मोबाइल और एक्सेसरी', icon: '📱' },
  { slug: 'electronics', nameEn: 'Electronics & appliances', nameHi: 'इलेक्ट्रॉनिक्स', icon: '📺' },
  { slug: 'home-kitchen', nameEn: 'Home & kitchen', nameHi: 'घर और रसोई', icon: '🍳' },
  { slug: 'beauty', nameEn: 'Beauty & personal care', nameHi: 'ब्यूटी और देखभाल', icon: '🧴' },
  { slug: 'baby-toys', nameEn: 'Baby & toys', nameHi: 'बच्चे और खिलौने', icon: '🧸' },
  { slug: 'stationery', nameEn: 'Books & stationery', nameHi: 'किताबें और स्टेशनरी', icon: '📚' },
  { slug: 'puja', nameEn: 'Puja & festive', nameHi: 'पूजा और त्योहार', icon: '🪔' },
  { slug: 'sports', nameEn: 'Sports & fitness', nameHi: 'खेल और फ़िटनेस', icon: '🏏' },
  { slug: 'hardware', nameEn: 'Hardware & tools', nameHi: 'हार्डवेयर और औज़ार', icon: '🔧' },
  { slug: 'garden', nameEn: 'Farming & garden', nameHi: 'खेती और बागवानी', icon: '🌱' },
  // Not gold or silver: those need a BIS hallmark, which the product form does not ask for.
  {
    slug: 'jewellery',
    nameEn: 'Fashion jewellery & watches',
    nameHi: 'आर्टिफ़िशियल गहने और घड़ियाँ',
    icon: '⌚',
  },
] as const;

/** Not taken back just because the customer changed their mind. */
export const NO_CHANGE_OF_MIND = [
  'grocery',
  'fruits-vegetables',
  'sweets-snacks',
  'beauty',
  'garden',
];

export const MAX_QTY = 20; // of one variant per order
export const MAX_CART_LINES = 50;
export const MAX_IMAGES = 6;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const uuid = z.string().uuid();
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);
export const pincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code');
const citySlug = z.string().regex(/^[a-z0-9-]{2,60}$/);

// ───────────── Addresses ─────────────

export const addressSchema = z
  .object({
    type: z.enum(['home', 'work', 'other']).default('home'),
    name: z.string().trim().min(2, 'Enter the name of the person receiving').max(120),
    phone: phoneSchema,
    line1: z.string().trim().min(5, 'Enter house number, street and area').max(200),
    line2: optText(200),
    landmark: optText(120),
    city: citySlug,
    pincode: pincodeSchema,
    isDefault: z.boolean().default(false),
  })
  .strict();
export type AddressInput = z.input<typeof addressSchema>;
export type AddressData = z.output<typeof addressSchema>;

export interface AddressView {
  id: string;
  type: 'home' | 'work' | 'other';
  name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string | null; // slug
  cityName: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

// ───────────── Catalogue ─────────────

export const PRODUCT_SORTS = ['popular', 'newest', 'price_asc', 'price_desc', 'rating'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

export const productQuerySchema = z.object({
  city: citySlug,
  q: z.string().trim().max(100).optional(),
  category: z.string().max(60).optional(),
  shop: z.string().max(80).optional(),
  minRupees: z.coerce.number().int().min(0).max(10_000_000).optional(),
  maxRupees: z.coerce.number().int().min(0).max(10_000_000).optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  inStock: z.enum(['1']).optional(),
  sort: z.enum(PRODUCT_SORTS).default('popular'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(48).default(24),
});
export type ProductQuery = z.output<typeof productQuerySchema>;

export interface CategoryView {
  id: string;
  slug: string;
  nameEn: string;
  nameHi: string;
  icon: string;
}

export interface ProductCard {
  id: string;
  slug: string;
  name: string;
  nameHi: string | null;
  brand: string | null;
  icon: string; // category icon, shown when there is no photo
  imageId: string | null;
  pricePaise: number;
  mrpPaise: number;
  variantId: string; // the cheapest one that is in stock
  variantLabel: string;
  variantCount: number;
  inStock: boolean;
  rating: number | null; // 1.0–5.0
  ratingCount: number;
  shopName: string;
  shopSlug: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
/** `fuzzy`: nothing matched exactly, these are close spellings. */
export type ProductList = Paged<ProductCard> & { fuzzy: boolean };

export interface VariantView {
  id: string;
  label: string;
  pricePaise: number;
  mrpPaise: number;
  /** Units left, capped at MAX_QTY so competitors cannot read a shop's real stock. */
  available: number;
}

export interface ReviewView {
  id: string;
  rating: number;
  comment: string | null;
  author: string;
  createdAt: string;
}

export interface ShopView {
  slug: string;
  shopName: string;
  description: string | null;
  city: string;
  cityNameEn: string;
  cityNameHi: string;
  addressLine: string;
  pincode: string;
  gstin: string | null;
  fssai: string | null;
  isOpen: boolean;
  since: string;
  productCount: number;
}

export interface ProductView extends Omit<ProductCard, 'variantId' | 'variantLabel'> {
  description: string | null;
  category: CategoryView;
  imageIds: string[];
  variants: VariantView[];
  shop: Pick<ShopView, 'slug' | 'shopName' | 'city' | 'cityNameEn' | 'cityNameHi' | 'isOpen'>;
  reviews: ReviewView[];
}

// ───────────── Vendor ─────────────

const GSTIN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export const vendorProfileSchema = z
  .object({
    shopName: z.string().trim().min(3, 'Enter your shop name').max(100),
    description: optText(500),
    ownerName: z.string().trim().min(2, 'Enter the owner’s name').max(120),
    phone: phoneSchema,
    city: citySlug,
    addressLine: z.string().trim().min(8, 'Enter the full shop address').max(250),
    pincode: pincodeSchema,
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .optional()
      .refine((v) => !v || GSTIN.test(v), 'Enter a valid 15-character GSTIN')
      .transform((v) => v || undefined),
    fssai: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || /^\d{14}$/.test(v), 'FSSAI licence has 14 digits')
      .transform((v) => v || undefined),
  })
  .strict();
export type VendorProfileInput = z.input<typeof vendorProfileSchema>;
export type VendorProfile = z.output<typeof vendorProfileSchema>;

export type VendorStatus = 'pending' | 'approved' | 'rejected' | 'suspended';
export interface VendorView {
  id: string;
  slug: string;
  shopName: string;
  description: string | null;
  ownerName: string;
  phone: string;
  city: string;
  cityNameEn: string;
  cityNameHi: string;
  addressLine: string;
  pincode: string;
  gstin: string | null;
  fssai: string | null;
  status: VendorStatus;
  statusReason: string | null;
  isOpen: boolean;
  createdAt: string;
}

const pricePaise = z.number().int().min(100, 'Price must be at least ₹1').max(100_000_000);
export const variantInputSchema = z
  .object({
    id: uuid.optional(), // set when editing an existing variant
    label: z.string().trim().min(1, 'Enter a size or pack, e.g. 1 kg').max(60),
    mrpPaise: pricePaise,
    pricePaise,
    stock: z.number().int().min(0).max(100_000),
  })
  .strict()
  .refine((v) => v.pricePaise <= v.mrpPaise, {
    message: 'Selling price cannot be more than MRP',
    path: ['pricePaise'],
  });

export const productInputSchema = z
  .object({
    name: z.string().trim().min(3, 'Enter the product name').max(140),
    nameHi: optText(140),
    brand: optText(80),
    description: optText(4000),
    categoryId: uuid,
    status: z.enum(['draft', 'active', 'hidden']),
    imageIds: z.array(uuid).max(MAX_IMAGES).default([]),
    variants: z.array(variantInputSchema).min(1, 'Add at least one size or pack').max(30),
  })
  .strict()
  .refine((p) => new Set(p.variants.map((v) => v.label.toLowerCase())).size === p.variants.length, {
    message: 'Each size or pack needs its own name',
    path: ['variants'],
  });
export type ProductInput = z.input<typeof productInputSchema>;
export type ProductData = z.output<typeof productInputSchema>;

export type ProductStatus = 'draft' | 'active' | 'hidden' | 'blocked';
export interface VendorProduct {
  id: string;
  slug: string;
  name: string;
  nameHi: string | null;
  brand: string | null;
  description: string | null;
  categoryId: string;
  icon: string;
  status: ProductStatus;
  imageIds: string[];
  variants: {
    id: string;
    label: string;
    mrpPaise: number;
    pricePaise: number;
    stock: number;
  }[];
  soldCount: number;
  shopName: string;
}

export interface VendorStats {
  toAccept: number;
  inProgress: number;
  deliveredToday: number;
  salesTodayPaise: number;
  sales30dPaise: number;
  commission30dPaise: number;
  products: number;
  lowStock: { id: string; name: string; label: string; stock: number }[];
}

// ───────────── Cart & checkout ─────────────

export const cartLineSchema = z
  .object({ variantId: uuid, qty: z.number().int().min(1).max(MAX_QTY) })
  .strict();
export const cartSchema = z
  .object({ items: z.array(cartLineSchema).max(MAX_CART_LINES) })
  .strict()
  .refine((c) => new Set(c.items.map((i) => i.variantId)).size === c.items.length, {
    message: 'The same item is in the cart twice',
    path: ['items'],
  });
export type CartLine = z.infer<typeof cartLineSchema>;

/** Why a cart line cannot be ordered right now. */
export type CartProblem =
  | 'unavailable' // product or shop is gone or off sale
  | 'other_city' // shop does not deliver to the chosen city
  | 'shop_closed'
  | 'out_of_stock'
  | 'low_stock'; // fewer left than asked for

export interface QuoteLine {
  variantId: string;
  qty: number;
  available: number;
  name: string;
  nameHi: string | null;
  variantLabel: string;
  productSlug: string;
  imageId: string | null;
  icon: string;
  pricePaise: number;
  mrpPaise: number;
  problem: CartProblem | null;
}
export interface QuoteShop {
  shopSlug: string;
  shopName: string;
  lines: QuoteLine[];
  subtotalPaise: number;
  deliveryPaise: number;
  discountPaise: number; // this shop's share of the coupon
  /** Add this much more from this shop for free delivery (0 = already free). */
  toFreeDeliveryPaise: number;
}
/** The API's own price for a cart. Lines with a problem are not counted in the totals. */
export interface CartQuote {
  shops: QuoteShop[];
  missing: string[]; // variant ids that no longer exist
  mrpPaise: number;
  subtotalPaise: number;
  deliveryPaise: number;
  discountPaise: number; // already taken off the total
  coupon: AppliedCoupon | null;
  totalPaise: number;
  canOrder: boolean;
  cod: { allowed: boolean; maxPaise: number };
  online: { allowed: boolean };
}

export const checkoutSchema = z
  .object({
    checkoutId: uuid, // made once per checkout screen; sending it twice never orders twice
    addressId: uuid,
    items: z.array(cartLineSchema).min(1, 'Your cart is empty').max(MAX_CART_LINES),
    paymentMethod: z.enum(['cod', 'online']),
    coupon: couponCodeSchema.optional(),
    /** What the customer saw. If prices changed meanwhile the order is refused, not silently changed. */
    expectedTotalPaise: z.number().int().positive(),
    note: optText(300),
  })
  .strict();
export type CheckoutInput = z.input<typeof checkoutSchema>;
export type CheckoutData = z.output<typeof checkoutSchema>;

// ───────────── Orders ─────────────

export type OrderStatus =
  | 'payment_pending'
  | 'placed'
  | 'accepted'
  | 'packed'
  | 'out_for_delivery'
  | 'delivered'
  | 'rejected'
  | 'cancelled';
/** The normal path, in order. */
export const ORDER_FLOW = [
  'placed',
  'accepted',
  'packed',
  'out_for_delivery',
  'delivered',
] as const satisfies readonly OrderStatus[];
export const OPEN_ORDER: readonly OrderStatus[] = [
  'placed',
  'accepted',
  'packed',
  'out_for_delivery',
];

/** What a shop may do next from each status. */
export const VENDOR_NEXT: Record<OrderStatus, readonly OrderStatus[]> = {
  payment_pending: [], // shops do not see it before it is paid
  placed: ['accepted', 'rejected'],
  accepted: ['packed', 'rejected'],
  packed: ['out_for_delivery'],
  out_for_delivery: ['delivered'],
  delivered: [],
  rejected: [],
  cancelled: [],
};
export const canCustomerCancel = (s: OrderStatus) =>
  s === 'payment_pending' || s === 'placed' || s === 'accepted';
export const orderNumber = (n: number) => `NZ${n}`;

const reason = z.string().trim().min(3, 'Please give a reason').max(255);
export const orderCancelSchema = z.object({ reason }).strict();
export const vendorOrderUpdateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('accepted') }).strict(),
  z.object({ status: z.literal('packed') }).strict(),
  z.object({ status: z.literal('out_for_delivery') }).strict(),
  z
    .object({
      status: z.literal('delivered'),
      code: z
        .string()
        .trim()
        .regex(/^\d{4}$/, 'Enter the 4-digit delivery code from the customer'),
    })
    .strict(),
  z.object({ status: z.literal('rejected'), reason }).strict(),
]);
export type VendorOrderUpdate = z.infer<typeof vendorOrderUpdateSchema>;
export const adminOrderUpdateSchema = z
  .object({ status: z.enum(['cancelled', 'delivered']), reason })
  .strict();
export type AdminOrderUpdate = z.infer<typeof adminOrderUpdateSchema>;

export const orderListSchema = z.object({
  group: z.enum(['open', 'done', 'all']).default('all'),
  status: z
    .enum([
      'placed',
      'accepted',
      'packed',
      'out_for_delivery',
      'delivered',
      'rejected',
      'cancelled',
    ])
    .optional(),
  q: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type OrderListQuery = z.output<typeof orderListSchema>;

export interface OrderItemView {
  id: string;
  name: string;
  variantLabel: string;
  imageId: string | null;
  pricePaise: number;
  mrpPaise: number;
  qty: number;
  productSlug: string | null; // null once the product is off sale
  rating: number | null; // the customer's own review
  returnedQty: number;
  canChangeMind: boolean; // can go back even if nothing is wrong with it
}
export interface OrderView {
  id: string;
  number: string; // NZ100001
  status: OrderStatus;
  statusReason: string | null;
  paymentMethod: 'cod' | 'online' | 'wallet';
  paymentStatus: 'pending' | 'paid' | 'refunded' | 'void';
  subtotalPaise: number;
  deliveryPaise: number;
  discountPaise: number; // coupon, paid by us and not by the shop
  couponCode: string | null;
  totalPaise: number;
  refundedPaise: number;
  createdAt: string;
  deliveredAt: string | null;
  shopName: string;
  shopSlug: string;
  shopPhone: string | null; // customer view, while the order is open
  ship: { name: string; phone: string; address: string; pincode: string };
  note: string | null;
  items: OrderItemView[];
  events: { status: OrderStatus; note: string | null; createdAt: string }[];
  deliveryCode: string | null; // customer view only, while the order is open
  commissionPaise: number | null; // vendor and staff views only
  returnUntil: string | null; // delivered orders
  returns: ReturnView[]; // newest first
  payBy: string | null; // customer view: an online order not paid by then is cancelled
  refunds: RefundView[]; // money going back through the payment company
}

export const reviewSchema = z
  .object({ rating: z.number().int().min(1).max(5), comment: optText(1000) })
  .strict();
export type ReviewInput = z.input<typeof reviewSchema>;

// ───────────── Admin ─────────────

export const vendorDecisionSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('approved') }).strict(),
  z.object({ status: z.literal('rejected'), reason }).strict(),
  z.object({ status: z.literal('suspended'), reason }).strict(),
]);
export type VendorDecision = z.infer<typeof vendorDecisionSchema>;

export const categoryInputSchema = z
  .object({
    nameEn: z.string().trim().min(2).max(80),
    nameHi: z.string().trim().min(2).max(80),
    icon: z.string().trim().min(1).max(16),
    sortOrder: z.number().int().min(0).max(999).default(0),
    isActive: z.boolean().default(true),
  })
  .strict();
/** Shop categories only: food and hygiene items go back only when something is wrong with them. */
export const shopCategoryInputSchema = categoryInputSchema.extend({
  returnable: z.boolean().default(true),
});
export type ShopCategoryInput = z.input<typeof shopCategoryInputSchema>;
export type CategoryInput = z.input<typeof categoryInputSchema>;
export interface AdminCategory extends CategoryView {
  sortOrder: number;
  isActive: boolean;
  returnable: boolean;
  productCount: number;
}

export const shopSettingsSchema = z
  .object({
    commissionPercent: z.number().min(0).max(50),
    deliveryPaise: z.number().int().min(0).max(100_000),
    freeDeliveryAbovePaise: z.number().int().min(0).max(100_000_000), // 0 = never free
    codEnabled: z.boolean(),
    codMaxPaise: z.number().int().min(0).max(100_000_000),
    onlineEnabled: z.boolean(),
    returnDays: z.number().int().min(1).max(30),
  })
  .strict();
export type ShopSettings = z.infer<typeof shopSettingsSchema>;

/** Percent off MRP, rounded down so we never overstate a discount. */
export const discountPercent = (mrpPaise: number, pricePaise: number) =>
  mrpPaise > pricePaise ? Math.floor(((mrpPaise - pricePaise) * 100) / mrpPaise) : 0;

/** "Aashirvaad Atta 5 kg" → "aashirvaad-atta-5-kg"; empty for names with no Latin letters. */
export const slugify = (s: string, max = 80) =>
  s
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/, '');
