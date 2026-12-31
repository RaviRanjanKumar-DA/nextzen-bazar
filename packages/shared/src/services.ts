import { z } from 'zod';
import { phoneSchema } from './auth.js';
import { istStartOfDay } from './site.js';
import { pincodeSchema, type Paged, type VendorDecision, type VendorStatus } from './shop.js';

// Home services module: shared by API, web and mobile. Money is integer paise, times are UTC instants.

/**
 * Starting catalogue, loaded by the seed. Staff change names, prices and minutes under
 * Admin → Services; the seed never overwrites that.
 * Service: [slug, English, Hindi, ₹ price, minutes, what is included (English), (Hindi)]
 */
type Starter = [string, string, string, number, number, string, string];
export const SERVICE_CATEGORIES: {
  slug: string;
  nameEn: string;
  nameHi: string;
  icon: string;
  services: Starter[];
}[] = [
  {
    slug: 'electrician',
    nameEn: 'Electrician',
    nameHi: 'बिजली मिस्त्री',
    icon: '💡',
    services: [
      [
        'electrician-visit',
        'Visit and check',
        'आकर जाँच',
        99,
        30,
        'Finds the fault and tells you the cost before any work.',
        'खराबी ढूँढकर काम से पहले खर्च बताएँगे।',
      ],
      [
        'fan-fitting',
        'Ceiling fan fitting',
        'पंखा लगाना',
        149,
        45,
        'Fitting or changing one fan. Fan not included.',
        'एक पंखा लगाना या बदलना। पंखा शामिल नहीं।',
      ],
      [
        'switch-socket',
        'Switch or socket change',
        'स्विच या सॉकेट बदलना',
        79,
        30,
        'One switch or socket. Parts not included.',
        'एक स्विच या सॉकेट। सामान शामिल नहीं।',
      ],
      [
        'inverter-fitting',
        'Inverter fitting',
        'इन्वर्टर लगाना',
        399,
        90,
        'Connecting inverter and battery to your wiring.',
        'इन्वर्टर और बैटरी को वायरिंग से जोड़ना।',
      ],
    ],
  },
  {
    slug: 'plumber',
    nameEn: 'Plumber',
    nameHi: 'प्लंबर',
    icon: '🚰',
    services: [
      [
        'plumber-visit',
        'Visit and check',
        'आकर जाँच',
        99,
        30,
        'Finds the leak or fault and tells you the cost before any work.',
        'लीकेज या खराबी ढूँढकर काम से पहले खर्च बताएँगे।',
      ],
      [
        'tap-repair',
        'Tap repair or change',
        'नल ठीक करना या बदलना',
        129,
        30,
        'One tap. New tap not included.',
        'एक नल। नया नल शामिल नहीं।',
      ],
      [
        'drain-block',
        'Blocked drain or sink',
        'जाम नाली या सिंक खोलना',
        249,
        60,
        'Opens one blocked sink, basin or bathroom drain.',
        'एक जाम सिंक, बेसिन या बाथरूम की नाली खोलना।',
      ],
      [
        'tank-cleaning',
        'Water tank cleaning',
        'पानी की टंकी की सफ़ाई',
        499,
        90,
        'One tank up to 1,000 litres.',
        '1,000 लीटर तक की एक टंकी।',
      ],
    ],
  },
  {
    slug: 'ac-cooler',
    nameEn: 'AC & cooler',
    nameHi: 'एसी और कूलर',
    icon: '❄️',
    services: [
      [
        'ac-service',
        'AC service',
        'एसी सर्विस',
        499,
        60,
        'Cleaning filters, coil and drain of one AC.',
        'एक एसी के फ़िल्टर, कॉइल और ड्रेन की सफ़ाई।',
      ],
      [
        'ac-fitting',
        'Split AC fitting',
        'स्प्लिट एसी लगाना',
        1299,
        150,
        'Fitting indoor and outdoor units. Extra pipe not included.',
        'इनडोर और आउटडोर यूनिट लगाना। अतिरिक्त पाइप शामिल नहीं।',
      ],
      [
        'cooler-repair',
        'Cooler repair',
        'कूलर ठीक करना',
        199,
        60,
        'Checking pump, motor and pads. Parts not included.',
        'पंप, मोटर और पैड की जाँच। सामान शामिल नहीं।',
      ],
    ],
  },
  {
    slug: 'appliance-repair',
    nameEn: 'Appliance repair',
    nameHi: 'घरेलू मशीन रिपेयर',
    icon: '🔌',
    services: [
      [
        'fridge-check',
        'Fridge check',
        'फ्रिज की जाँच',
        199,
        45,
        'Finds the fault and tells you the repair cost.',
        'खराबी ढूँढकर रिपेयर का खर्च बताएँगे।',
      ],
      [
        'washing-machine-check',
        'Washing machine check',
        'वॉशिंग मशीन की जाँच',
        199,
        45,
        'Finds the fault and tells you the repair cost.',
        'खराबी ढूँढकर रिपेयर का खर्च बताएँगे।',
      ],
      [
        'water-purifier',
        'RO water purifier service',
        'आरओ सर्विस',
        299,
        45,
        'Cleaning and check. New filters not included.',
        'सफ़ाई और जाँच। नए फ़िल्टर शामिल नहीं।',
      ],
    ],
  },
  {
    slug: 'carpenter',
    nameEn: 'Carpenter',
    nameHi: 'बढ़ई',
    icon: '🪚',
    services: [
      [
        'carpenter-visit',
        'Visit and check',
        'आकर जाँच',
        99,
        30,
        'Looks at the work and tells you the cost.',
        'काम देखकर खर्च बताएँगे।',
      ],
      [
        'lock-fitting',
        'Door lock fitting',
        'दरवाज़े का ताला लगाना',
        199,
        45,
        'One lock. Lock not included.',
        'एक ताला। ताला शामिल नहीं।',
      ],
      [
        'furniture-repair',
        'Bed, door or cupboard repair',
        'बेड, दरवाज़ा या अलमारी की मरम्मत',
        299,
        90,
        'Small repair of one item. Wood not included.',
        'एक सामान की छोटी मरम्मत। लकड़ी शामिल नहीं।',
      ],
    ],
  },
  {
    slug: 'cleaning',
    nameEn: 'Home cleaning',
    nameHi: 'घर की सफ़ाई',
    icon: '🧹',
    services: [
      [
        'bathroom-cleaning',
        'Bathroom deep cleaning',
        'बाथरूम की गहरी सफ़ाई',
        399,
        60,
        'One bathroom: tiles, floor, toilet and basin.',
        'एक बाथरूम: टाइल, फ़र्श, टॉयलेट और बेसिन।',
      ],
      [
        'kitchen-cleaning',
        'Kitchen deep cleaning',
        'रसोई की गहरी सफ़ाई',
        799,
        120,
        'Slab, tiles, stove, sink and outside of cupboards.',
        'स्लैब, टाइल, चूल्हा, सिंक और अलमारी का बाहरी हिस्सा।',
      ],
      [
        'sofa-cleaning',
        'Sofa cleaning (5 seats)',
        'सोफ़ा सफ़ाई (5 सीट)',
        599,
        90,
        'Vacuum and shampoo.',
        'वैक्यूम और शैंपू।',
      ],
    ],
  },
  {
    slug: 'painter',
    nameEn: 'Painter',
    nameHi: 'पेंटर',
    icon: '🎨',
    services: [
      [
        'painter-visit',
        'Visit and measure',
        'आकर नाप लेना',
        99,
        45,
        'Measures the walls and gives a written cost.',
        'दीवारें नापकर लिखित खर्च देंगे।',
      ],
      [
        'one-wall',
        'Paint one wall',
        'एक दीवार पेंट',
        799,
        180,
        'Labour for one wall, two coats. Paint not included.',
        'एक दीवार, दो कोट की मज़दूरी। पेंट शामिल नहीं।',
      ],
    ],
  },
  {
    slug: 'pest-control',
    nameEn: 'Pest control',
    nameHi: 'कीट नियंत्रण',
    icon: '🪳',
    services: [
      [
        'cockroach-control',
        'Cockroach and ant treatment',
        'तिलचट्टे और चींटी का इलाज',
        699,
        60,
        'Kitchen and bathrooms of one home.',
        'एक घर की रसोई और बाथरूम।',
      ],
      [
        'termite-check',
        'Termite check',
        'दीमक की जाँच',
        199,
        45,
        'Checks the home and tells you the treatment cost.',
        'घर देखकर इलाज का खर्च बताएँगे।',
      ],
    ],
  },
  {
    slug: 'bike-car-repair',
    nameEn: 'Bike & car mechanic',
    nameHi: 'बाइक और कार मिस्त्री',
    icon: '🏍️',
    services: [
      [
        'mechanic-visit',
        'Visit and check',
        'आकर जाँच',
        149,
        30,
        'Looks at one bike or car at your place and tells you the cost before any work.',
        'आपके घर एक बाइक या कार देखकर काम से पहले खर्च बताएँगे।',
      ],
      [
        'puncture-repair',
        'Bike puncture repair',
        'बाइक का पंचर बनाना',
        129,
        30,
        'One tyre, one puncture. New tube not included.',
        'एक टायर, एक पंचर। नई ट्यूब शामिल नहीं।',
      ],
      [
        'bike-service',
        'Bike or scooter service',
        'बाइक या स्कूटर की सर्विस',
        349,
        90,
        'Cleaning, chain, brakes and general check. Oil and parts not included.',
        'सफ़ाई, चेन, ब्रेक और पूरी जाँच। ऑयल और पुर्ज़े शामिल नहीं।',
      ],
      [
        'car-battery-start',
        'Car not starting',
        'कार स्टार्ट न होना',
        299,
        45,
        'Battery check and jump start. New battery not included.',
        'बैटरी की जाँच और जंप स्टार्ट। नई बैटरी शामिल नहीं।',
      ],
    ],
  },
  {
    slug: 'beautician',
    nameEn: 'Beautician at home',
    nameHi: 'घर पर ब्यूटीशियन',
    icon: '💇',
    services: [
      [
        'threading',
        'Eyebrow and upper lip threading',
        'आइब्रो और अपर लिप थ्रेडिंग',
        99,
        30,
        'For one person.',
        'एक व्यक्ति के लिए।',
      ],
      [
        'home-facial',
        'Facial and clean-up',
        'फेशियल और क्लीन-अप',
        499,
        60,
        'For one person. Cream and other items included.',
        'एक व्यक्ति के लिए। क्रीम और सामान शामिल।',
      ],
      [
        'mehndi-hands',
        'Mehndi on both hands',
        'दोनों हाथों पर मेहंदी',
        299,
        60,
        'Simple design, one person. Mehndi included.',
        'साधारण डिज़ाइन, एक व्यक्ति। मेहंदी शामिल।',
      ],
      [
        'party-makeup',
        'Party make-up',
        'पार्टी मेकअप',
        999,
        90,
        'Make-up and simple hairstyle for one person.',
        'एक व्यक्ति का मेकअप और साधारण हेयरस्टाइल।',
      ],
    ],
  },
  {
    slug: 'laundry',
    nameEn: 'Laundry pick-up',
    nameHi: 'लॉन्ड्री पिक-अप',
    icon: '🧺',
    services: [
      [
        'wash-iron',
        'Wash and iron (10 clothes)',
        'धुलाई और प्रेस (10 कपड़े)',
        199,
        30,
        'Picked up at your home and brought back in about 2 days. Give the finish code when you get them back.',
        'घर से ले जाएँगे और लगभग 2 दिन में लौटाएँगे। कपड़े वापस मिलने पर ही 4 अंकों का कोड बताएँ।',
      ],
      [
        'iron-only',
        'Iron only (10 clothes)',
        'सिर्फ़ प्रेस (10 कपड़े)',
        99,
        30,
        'Picked up at your home and brought back the next day. Give the finish code when you get them back.',
        'घर से ले जाएँगे और अगले दिन लौटाएँगे। कपड़े वापस मिलने पर ही 4 अंकों का कोड बताएँ।',
      ],
      [
        'blanket-wash',
        'Blanket or quilt wash',
        'कंबल या रज़ाई की धुलाई',
        249,
        30,
        'One blanket. Brought back in about 3 days. Give the finish code when you get it back.',
        'एक कंबल। लगभग 3 दिन में लौटाएँगे। कंबल वापस मिलने पर ही 4 अंकों का कोड बताएँ।',
      ],
    ],
  },
  {
    slug: 'photographer',
    nameEn: 'Photographer',
    nameHi: 'फ़ोटोग्राफ़र',
    icon: '📷',
    services: [
      [
        'event-photos',
        'Small event photos (2 hours)',
        'छोटे कार्यक्रम की फ़ोटो (2 घंटे)',
        1499,
        120,
        'Birthday, puja or family event. Photos sent to your phone. Printed album not included.',
        'जन्मदिन, पूजा या पारिवारिक कार्यक्रम। फ़ोटो आपके फ़ोन पर भेजेंगे। छपा एल्बम शामिल नहीं।',
      ],
      [
        'wedding-talk',
        'Wedding photo and video: visit and cost',
        'शादी की फ़ोटो और वीडियो: मिलकर खर्च जानें',
        99,
        45,
        'Meets you, shows past work and gives a written cost.',
        'आपसे मिलकर पुराना काम दिखाएँगे और लिखित खर्च देंगे।',
      ],
    ],
  },
];

export const SLOT_HOURS = 2;
export const BOOKING_DAYS = 7; // today and the next six
export const MAX_SKILLS = 20; // kinds of work per worker
export const MAX_SERVICE_QTY = 10;
export const MAX_JOB_MINUTES = 600;
export const MAX_OPEN_REQUESTS = 5; // per customer: nobody can fill up a whole day
const HOUR = 3_600_000;

const uuid = z.string().uuid();
const citySlug = z.string().regex(/^[a-z0-9-]{2,60}$/);
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => v || undefined);
const reason = z.string().trim().min(3, 'Please give a reason').max(255);

// ───────────── Catalogue ─────────────

export interface ServiceView {
  id: string;
  nameEn: string;
  nameHi: string;
  detailsEn: string | null;
  detailsHi: string | null;
  pricePaise: number;
  minutes: number;
}
export interface ServiceCategoryCard {
  id: string;
  slug: string;
  nameEn: string;
  nameHi: string;
  icon: string;
  fromPaise: number | null; // cheapest service; null = none on offer
  workers: number; // taking jobs in the asked city now
}
export interface ServiceCategoryView extends ServiceCategoryCard {
  services: ServiceView[];
  rating: number | null; // 1.0–5.0, all finished jobs of this kind
  ratingCount: number;
  reviews: {
    id: string;
    rating: number;
    comment: string | null;
    author: string;
    createdAt: string;
  }[];
}

/** One arrival window. `free` = a worker can still take it. */
export interface ServiceSlot {
  start: string;
  free: boolean;
}
export const slotQuerySchema = z.object({
  city: citySlug,
  category: z.string().max(60),
  minutes: z.coerce.number().int().min(1).max(MAX_JOB_MINUTES).default(60),
});
export type SlotQuery = z.output<typeof slotQuerySchema>;

export interface SlotRules {
  openHour: number;
  closeHour: number;
  noticeHours: number;
}
/** Arrival windows (IST) from now on. A long job must fit before closing, or start first thing. */
export function slotStarts(r: SlotRules, minutes: number, now = new Date()): Date[] {
  const earliest = now.getTime() + r.noticeHours * HOUR;
  const today = istStartOfDay(now).getTime();
  const out: Date[] = [];
  for (let day = 0; day < BOOKING_DAYS; day++)
    for (let h = r.openHour; h + SLOT_HOURS <= r.closeHour; h += SLOT_HOURS) {
      const start = today + (day * 24 + h) * HOUR;
      const fits = h + minutes / 60 <= r.closeHour || h === r.openHour;
      if (start >= earliest && fits) out.push(new Date(start));
    }
  return out;
}
/** Until when the worker is busy: at least the whole arrival window. */
export const jobEnd = (start: Date, minutes: number) =>
  new Date(start.getTime() + Math.max(SLOT_HOURS * HOUR, minutes * 60_000));

// ───────────── Worker (service provider) ─────────────

export const providerProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Enter your full name').max(120),
    about: optText(500),
    phone: phoneSchema,
    city: citySlug,
    addressLine: z.string().trim().min(8, 'Enter your full address').max(250),
    pincode: pincodeSchema,
    experienceYears: z.number().int().min(0).max(60),
    categoryIds: z.array(uuid).min(1, 'Choose at least one kind of work').max(MAX_SKILLS),
  })
  .strict();
export type ProviderProfileInput = z.input<typeof providerProfileSchema>;
export type ProviderProfile = z.output<typeof providerProfileSchema>;

export interface ProviderView {
  id: string;
  name: string;
  about: string | null;
  phone: string;
  city: string;
  cityNameEn: string;
  cityNameHi: string;
  addressLine: string;
  pincode: string;
  experienceYears: number;
  skills: { id: string; nameEn: string; nameHi: string; icon: string }[];
  status: VendorStatus;
  statusReason: string | null;
  isOnline: boolean;
  rating: number | null;
  ratingCount: number;
  jobsDone: number;
  createdAt: string;
  photoId: string | null;
  photoChecked: boolean; // customers see it only then
}
export interface ProviderStats {
  newJobs: number;
  upcoming: number;
  doneToday: number;
  earnedTodayPaise: number; // after commission
  earned30dPaise: number;
  commission30dPaise: number;
}
export const skillsSchema = z
  .object({ categoryIds: z.array(uuid).min(1).max(MAX_SKILLS) })
  .strict();

/** Approving a worker who enters people's homes needs a photo-ID check by our staff first. */
export type ProviderDecision = VendorDecision & { idChecked?: boolean; photoId?: string };
export const providerDecisionSchema = z.discriminatedUnion('status', [
  z
    .object({
      status: z.literal('approved'),
      idChecked: z.literal(true, { message: 'Check the worker’s photo ID first' }),
      photoId: uuid.optional(), // the photo that was compared with it
    })
    .strict(),
  z.object({ status: z.literal('rejected'), reason }).strict(),
  z.object({ status: z.literal('suspended'), reason }).strict(),
]);

export const photoDecisionSchema = z.object({ photoId: uuid, ok: z.boolean() }).strict();
export type PhotoDecision = z.infer<typeof photoDecisionSchema>;

// ───────────── Booking ─────────────

export const BOOKING_STATUSES = [
  'requested',
  'assigned',
  'on_the_way',
  'in_progress',
  'completed',
  'cancelled',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
/** The normal path, in order. */
export const BOOKING_FLOW = [
  'requested',
  'assigned',
  'on_the_way',
  'in_progress',
  'completed',
] as const satisfies readonly BookingStatus[];
export const OPEN_BOOKING: readonly BookingStatus[] = [
  'requested',
  'assigned',
  'on_the_way',
  'in_progress',
];
/** Until the worker sets off, the customer can cancel or change the time. */
export const canChangeBooking = (s: BookingStatus) => s === 'requested' || s === 'assigned';
export const bookingNumber = (n: number) => `NS${n}`;

export const bookingSchema = z
  .object({
    requestId: uuid, // made once per booking screen; sending it twice never books twice
    addressId: uuid,
    category: z.string().max(60),
    items: z
      .array(
        z.object({ serviceId: uuid, qty: z.number().int().min(1).max(MAX_SERVICE_QTY) }).strict(),
      )
      .min(1, 'Choose a service')
      .max(20)
      .refine((i) => new Set(i.map((x) => x.serviceId)).size === i.length, 'Chosen twice'),
    slotStart: z.string().datetime(),
    /** What the customer saw. If prices changed meanwhile the booking is refused. */
    expectedTotalPaise: z.number().int().positive(),
    note: optText(300),
  })
  .strict();
export type BookingInput = z.input<typeof bookingSchema>;
export type BookingData = z.output<typeof bookingSchema>;

export const rescheduleSchema = z.object({ slotStart: z.string().datetime() }).strict();
export const providerJobUpdateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('on_the_way') }).strict(),
  z.object({ status: z.literal('in_progress') }).strict(),
  z
    .object({
      status: z.literal('completed'),
      code: z
        .string()
        .trim()
        .regex(/^\d{4}$/, 'Enter the 4-digit code from the customer'),
    })
    .strict(),
  /** Cannot come: the job goes back to other workers. */
  z.object({ status: z.literal('requested'), reason }).strict(),
]);
export type ProviderJobUpdate = z.infer<typeof providerJobUpdateSchema>;
export const PROVIDER_NEXT: Record<BookingStatus, readonly BookingStatus[]> = {
  requested: [],
  assigned: ['on_the_way', 'requested'],
  on_the_way: ['in_progress', 'requested'],
  in_progress: ['completed'],
  completed: [],
  cancelled: [],
};
/** Parts or more work, agreed at the home. The customer agrees by telling the finish code. */
export const extraChargeSchema = z
  .object({
    extraPaise: z.number().int().min(0).max(2_000_000, 'At most ₹20,000. Please call support.'),
    extraNote: optText(200),
  })
  .strict()
  .refine((e) => !e.extraPaise || e.extraNote, {
    message: 'Write what the extra charge is for',
    path: ['extraNote'],
  });
export type ExtraCharge = z.output<typeof extraChargeSchema>;

export const adminBookingUpdateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('assigned'), providerId: uuid }).strict(),
  z.object({ status: z.literal('cancelled'), reason }).strict(),
  z.object({ status: z.literal('completed'), reason }).strict(),
]);
export type AdminBookingUpdate = z.infer<typeof adminBookingUpdateSchema>;

export const bookingListSchema = z.object({
  group: z.enum(['open', 'done', 'all']).default('all'),
  status: z.enum(BOOKING_STATUSES).optional(),
  q: z.string().trim().max(60).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type BookingListQuery = z.output<typeof bookingListSchema>;

export interface BookingView {
  id: string;
  number: string; // NS100001
  status: BookingStatus;
  statusReason: string | null;
  city: string; // slug
  category: { slug: string; nameEn: string; nameHi: string; icon: string };
  slotStart: string;
  items: { nameEn: string; nameHi: string; pricePaise: number; qty: number }[];
  minutes: number;
  subtotalPaise: number;
  extraPaise: number;
  extraNote: string | null;
  totalPaise: number;
  paymentStatus: 'pending' | 'paid' | 'refunded' | 'void';
  createdAt: string;
  completedAt: string | null;
  worker: {
    id: string;
    name: string;
    phone: string | null; // while the booking is open
    rating: number | null;
    ratingCount: number;
    experienceYears: number;
    photoId: string | null;
  } | null;
  visit: { name: string; phone: string; address: string; pincode: string };
  note: string | null;
  events: { status: BookingStatus; note: string | null; createdAt: string }[];
  finishCode: string | null; // customer view only, while the work is going on
  commissionPaise: number | null; // worker and staff views only
  rating: number | null; // the customer's own review
}
export type BookingPage = Paged<BookingView>;

// ───────────── Admin ─────────────

export const serviceInputSchema = z
  .object({
    categoryId: uuid,
    nameEn: z.string().trim().min(2).max(100),
    nameHi: z.string().trim().min(2).max(100),
    detailsEn: optText(400),
    detailsHi: optText(400),
    pricePaise: z.number().int().min(100, 'Price must be at least ₹1').max(10_000_000),
    minutes: z.number().int().min(10).max(MAX_JOB_MINUTES),
    sortOrder: z.number().int().min(0).max(999).default(0),
    isActive: z.boolean().default(true),
  })
  .strict();
export type ServiceInput = z.input<typeof serviceInputSchema>;
export type ServiceData = z.output<typeof serviceInputSchema>;
export interface AdminServiceCategory {
  id: string;
  slug: string;
  nameEn: string;
  nameHi: string;
  icon: string;
  sortOrder: number;
  isActive: boolean;
  workers: number;
  services: (ServiceView & { categoryId: string; sortOrder: number; isActive: boolean })[];
}

export const serviceSettingsSchema = z
  .object({
    commissionPercent: z.number().min(0).max(50),
    openHour: z.number().int().min(0).max(22),
    closeHour: z.number().int().min(2).max(24),
    noticeHours: z.number().int().min(0).max(72),
  })
  .strict()
  .refine((s) => s.closeHour - s.openHour >= SLOT_HOURS, {
    message: 'Closing time must be at least 2 hours after opening',
    path: ['closeHour'],
  });
export type ServiceSettings = z.infer<typeof serviceSettingsSchema>;
