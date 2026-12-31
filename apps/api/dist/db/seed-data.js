"use strict";
/** Reference data loaded by the seed. Safe to re-run (everything is upserted). */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SETTINGS = exports.TEMPLATES = exports.PILOT = exports.MODULE_KEYS = exports.BIHAR_CITIES = exports.ROLES = exports.PERMISSIONS = void 0;
exports.PERMISSIONS = {
    // customer
    'profile.manage.own': 'View and edit own profile, addresses, consents',
    'wallet.read.own': 'View own wallet and transactions',
    'orders.create': 'Place orders and bookings',
    'orders.read.own': 'View own orders and bookings',
    'tickets.create': 'Raise support tickets',
    'tickets.read.own': 'View own support tickets',
    'chat.use': 'Use in-app chat and assistant',
    'reviews.write': 'Write reviews and ratings',
    // vendor
    'catalog.manage.own': 'Manage own products, stock and prices',
    'orders.read.vendor': 'View orders for own products',
    'orders.fulfil.vendor': 'Accept, pack and ship own orders',
    'payouts.read.own': 'View own payouts and commissions',
    'kyc.submit': 'Submit KYC documents',
    // service provider
    'bookings.read.assigned': 'View jobs assigned to me',
    'bookings.update.assigned': 'Update status of my jobs',
    'schedule.manage.own': 'Manage own availability',
    // agent
    'govt.applications.process': 'Process govt-service applications',
    'travel.bookings.process': 'Process travel bookings',
    // support
    'tickets.read.all': 'View all tickets',
    'tickets.reply': 'Reply to and resolve tickets',
    'chat.takeover': 'Take over chatbot conversations',
    'users.read.all': 'Look up any customer',
    'orders.read.all': 'View any order or booking',
    // admin
    'users.manage': 'Block/unblock users, change roles',
    'kyc.approve': 'Approve or reject KYC',
    'catalog.manage.all': 'Manage all catalogue and listings',
    'orders.manage.all': 'Cancel/refund any order or booking',
    'payouts.manage': 'Run vendor/provider payouts',
    'settings.manage': 'Edit app settings and feature flags',
    'integrations.manage': 'Manage integration keys',
    'ai.manage': 'Manage AI providers, models and limits',
    'audit.read': 'Read audit logs',
    'roles.manage': 'Create and edit roles and their permissions',
};
const CUSTOMER = [
    'profile.manage.own',
    'wallet.read.own',
    'orders.create',
    'orders.read.own',
    'tickets.create',
    'tickets.read.own',
    'chat.use',
    'reviews.write',
];
const PARTNER_BASE = [
    'profile.manage.own',
    'wallet.read.own',
    'chat.use',
    'kyc.submit',
    'payouts.read.own',
];
exports.ROLES = [
    {
        key: 'super_admin',
        name: 'Super Admin',
        description: 'Owner — every permission, cannot be removed or blocked',
        permissions: Object.keys(exports.PERMISSIONS),
    },
    {
        key: 'manager',
        name: 'Manager',
        description: 'Runs daily operations: orders, catalogue, KYC, support',
        permissions: [
            'profile.manage.own',
            'chat.use',
            'users.read.all',
            'orders.read.all',
            'orders.manage.all',
            'catalog.manage.all',
            'kyc.approve',
            'tickets.read.all',
            'tickets.reply',
            'chat.takeover',
            'audit.read',
        ],
    },
    {
        key: 'executive',
        name: 'Executive',
        description: 'Office staff: looks up customers and orders, answers tickets',
        permissions: [
            'profile.manage.own',
            'chat.use',
            'users.read.all',
            'orders.read.all',
            'tickets.read.all',
            'tickets.reply',
        ],
    },
    {
        key: 'customer',
        name: 'Customer',
        description: 'Shops and books services',
        permissions: CUSTOMER,
    },
    {
        key: 'vendor',
        name: 'Vendor',
        description: 'Sells products on the marketplace',
        permissions: [
            ...PARTNER_BASE,
            'catalog.manage.own',
            'orders.read.vendor',
            'orders.fulfil.vendor',
        ],
    },
    {
        key: 'service_provider',
        name: 'Service provider',
        description: 'Plumber, electrician, doctor, gardener…',
        permissions: [
            ...PARTNER_BASE,
            'bookings.read.assigned',
            'bookings.update.assigned',
            'schedule.manage.own',
        ],
    },
    {
        key: 'agent',
        name: 'Agent',
        description: 'Processes govt-service and travel requests',
        permissions: [...PARTNER_BASE, 'govt.applications.process', 'travel.bookings.process'],
    },
    {
        key: 'support',
        name: 'Support',
        description: 'Customer support staff',
        permissions: [
            'profile.manage.own',
            'chat.use',
            'tickets.read.all',
            'tickets.reply',
            'chat.takeover',
            'users.read.all',
            'orders.read.all',
        ],
    },
    {
        key: 'admin',
        name: 'Admin',
        description: 'Full platform control (cannot touch the Super Admin)',
        permissions: Object.keys(exports.PERMISSIONS),
    },
];
exports.BIHAR_CITIES = [
    {
        slug: 'bettiah', // West Champaran
        nameEn: 'Bettiah',
        nameHi: 'बेतिया',
        lat: 26.8028,
        lng: 84.517,
        isActive: true,
    },
    {
        slug: 'motihari', // East Champaran
        nameEn: 'Motihari',
        nameHi: 'मोतिहारी',
        lat: 26.647,
        lng: 84.9089,
        isActive: true,
    },
    {
        slug: 'patna',
        nameEn: 'Patna',
        nameHi: 'पटना',
        lat: 25.594095,
        lng: 85.137566,
        isActive: false,
    },
    { slug: 'gaya', nameEn: 'Gaya', nameHi: 'गया', lat: 24.791355, lng: 85.000237, isActive: false },
    {
        slug: 'muzaffarpur',
        nameEn: 'Muzaffarpur',
        nameHi: 'मुज़फ़्फ़रपुर',
        lat: 26.120888,
        lng: 85.364723,
        isActive: false,
    },
    {
        slug: 'bhagalpur',
        nameEn: 'Bhagalpur',
        nameHi: 'भागलपुर',
        lat: 25.244462,
        lng: 86.971832,
        isActive: false,
    },
    {
        slug: 'darbhanga',
        nameEn: 'Darbhanga',
        nameHi: 'दरभंगा',
        lat: 26.152035,
        lng: 85.897014,
        isActive: false,
    },
];
exports.MODULE_KEYS = [
    'shop',
    'home_services',
    'health',
    'property',
    'rental',
    'travel',
    'govt',
    'garden',
];
exports.PILOT = { cities: ['bettiah', 'motihari'], modules: ['shop', 'home_services'] };
exports.TEMPLATES = [
    {
        event: 'otp',
        channel: 'sms',
        locale: 'en',
        body: '{{otp}} is your NextZen Bazar login code. Valid for 5 minutes. Do not share it.',
    },
    {
        event: 'otp',
        channel: 'sms',
        locale: 'hi',
        body: '{{otp}} आपका NextZen Bazar लॉगिन कोड है। 5 मिनट तक मान्य। इसे किसी से साझा न करें।',
    },
    {
        event: 'otp',
        channel: 'whatsapp',
        locale: 'en',
        body: '{{otp}} is your NextZen Bazar login code. Valid for 5 minutes.',
    },
    {
        event: 'otp',
        channel: 'whatsapp',
        locale: 'hi',
        body: '{{otp}} आपका NextZen Bazar लॉगिन कोड है। 5 मिनट तक मान्य।',
    },
    {
        event: 'welcome',
        channel: 'in_app',
        locale: 'en',
        subject: 'Welcome to NextZen Bazar',
        body: 'Hi {{name}}, shop and book services — all in one place.',
    },
    {
        event: 'welcome',
        channel: 'in_app',
        locale: 'hi',
        subject: 'NextZen Bazar में आपका स्वागत है',
        body: 'नमस्ते {{name}}, खरीदारी और सेवाएँ — सब एक ही जगह।',
    },
    {
        event: 'welcome',
        channel: 'email',
        locale: 'en',
        subject: 'Welcome to NextZen Bazar',
        body: 'Hi {{name}},\n\nThanks for joining NextZen Bazar. Need help? Call {{supportPhone}}.',
    },
    {
        event: 'welcome',
        channel: 'email',
        locale: 'hi',
        subject: 'NextZen Bazar में आपका स्वागत है',
        body: 'नमस्ते {{name}},\n\nNextZen Bazar से जुड़ने के लिए धन्यवाद। सहायता के लिए {{supportPhone}} पर कॉल करें।',
    },
];
exports.SETTINGS = {
    'support.phone': '8851015209',
    'support.hours': '09:00-21:00 IST',
    'commission.default_percent': 10,
    'delivery.fee_paise': 3000, // ₹30 per shop
    'delivery.free_above_paise': 49900, // free from ₹499
    'cod.max_order_paise': 500000, // ₹5,000
    'cod.enabled': true,
    'returns.days': 7,
    'online.enabled': true, // shown only once a payment company is set up
    'services.commission_percent': 10,
    'services.open_hour': 8, // IST
    'services.close_hour': 20,
    'services.notice_hours': 2,
    'wallet.max_balance_paise': 10000000, // ₹1,00,000
    'policy.version': '2026-12-01',
};
//# sourceMappingURL=seed-data.js.map