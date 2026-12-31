"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@nestjs/core");
const app_module_1 = require("../app.module");
const env_1 = require("../config/env");
const prisma_service_1 = require("../prisma/prisma.service");
const providers_service_1 = require("../services/providers.service");
const vendors_service_1 = require("../shop/vendors.service");
const SHOPS = [
    {
        phone: '+919999900011',
        name: 'Champaran Kirana (Demo)',
        city: 'bettiah',
        pincode: '845438',
        items: [
            [
                'Chakki Fresh Atta',
                'चक्की आटा',
                'grocery',
                [
                    ['5 kg', 260, 235, 40],
                    ['10 kg', 510, 455, 25],
                ],
            ],
            ['Marcha Chura', 'मर्चा चूड़ा', 'grocery', [['1 kg', 140, 120, 30]]],
            [
                'Mustard Oil',
                'सरसों का तेल',
                'grocery',
                [
                    ['1 L', 185, 169, 50],
                    ['5 L', 900, 829, 10],
                ],
            ],
            ['Masoor Dal', 'मसूर दाल', 'grocery', [['1 kg', 120, 99, 60]]],
            ['Alphonso Mango', 'आम', 'fruits-vegetables', [['1 kg', 180, 150, 4]]],
            ['Silao Khaja', 'सिलाव खाजा', 'sweets-snacks', [['500 g', 200, 180, 15]]],
        ],
    },
    {
        phone: '+919999900012',
        name: 'Naya Bazar Fashion (Demo)',
        city: 'bettiah',
        pincode: '845438',
        items: [
            [
                'Cotton Kurta for Men',
                'सूती कुर्ता',
                'fashion',
                [
                    ['M', 899, 549, 8],
                    ['L', 899, 549, 6],
                    ['XL', 949, 599, 0],
                ],
            ],
            ['Printed Cotton Saree', 'सूती साड़ी', 'fashion', [['Free size', 1299, 799, 12]]],
            [
                'Running Shoes',
                'दौड़ने के जूते',
                'footwear',
                [
                    ['8', 1499, 899, 5],
                    ['9', 1499, 899, 3],
                ],
            ],
        ],
    },
    {
        phone: '+919999900013',
        name: 'Motihari Mobile Point (Demo)',
        city: 'motihari',
        pincode: '845401',
        items: [
            ['Fast Charger 20W', 'फ़ास्ट चार्जर', 'mobiles', [['White', 799, 449, 20]]],
            ['Bluetooth Earphones', 'ब्लूटूथ ईयरफ़ोन', 'mobiles', [['Black', 1999, 999, 9]]],
            ['LED Bulb 9W', 'एलईडी बल्ब', 'electronics', [['Pack of 2', 240, 175, 35]]],
            ['Steel Kadhai', 'स्टील कड़ाही', 'home-kitchen', [['24 cm', 950, 699, 7]]],
        ],
    },
];
const WORKERS = [
    { phone: '+919999900021', name: 'Ram Prasad (Demo)', city: 'bettiah', pincode: '845438' },
    { phone: '+919999900022', name: 'Shyam Lal (Demo)', city: 'bettiah', pincode: '845438' },
    { phone: '+919999900023', name: 'Mohan Sah (Demo)', city: 'motihari', pincode: '845401' },
];
async function main() {
    if ((0, env_1.loadEnv)().NODE_ENV === 'production')
        throw new Error('Demo data is not for a live server');
    const app = await core_1.NestFactory.createApplicationContext(app_module_1.AppModule, { logger: ['error'] });
    try {
        const prisma = app.get(prisma_service_1.PrismaService);
        const vendors = app.get(vendors_service_1.VendorsService);
        const owner = await prisma.user.findFirstOrThrow({
            where: { roles: { some: { role: { key: 'super_admin' } } } },
        });
        const customer = await prisma.role.findUniqueOrThrow({ where: { key: 'customer' } });
        const categories = new Map((await prisma.category.findMany()).map((c) => [c.slug, c.id]));
        const addUser = (phone, name) => prisma.user.create({
            data: {
                phone,
                name,
                phoneVerifiedAt: new Date(),
                identities: { create: { provider: 'phone', providerId: phone } },
                wallet: { create: {} },
                roles: { create: { roleId: customer.id } },
            },
        });
        for (const s of SHOPS) {
            if (await prisma.user.findUnique({ where: { phone: s.phone } }))
                continue;
            const user = await addUser(s.phone, 'Demo Seller');
            const { vendor } = await vendors.apply(user.id, {
                shopName: s.name,
                ownerName: 'Demo Seller',
                phone: s.phone,
                city: s.city,
                addressLine: 'Main Road (demo address)',
                pincode: s.pincode,
                description: 'Made-up shop for testing.',
                gstin: undefined,
                fssai: undefined,
            });
            await vendors.decide(owner.id, vendor.id, { status: 'approved' });
            const row = await vendors.require(user.id, true);
            for (const [name, nameHi, category, variants] of s.items)
                await vendors.saveProduct(row, {
                    name,
                    nameHi,
                    brand: undefined,
                    description: undefined,
                    categoryId: categories.get(category),
                    status: 'active',
                    imageIds: [],
                    variants: variants.map(([label, mrp, price, stock]) => ({
                        label,
                        mrpPaise: mrp * 100,
                        pricePaise: price * 100,
                        stock,
                    })),
                });
        }
        const providers = app.get(providers_service_1.ProvidersService);
        const kinds = await prisma.serviceCategory.findMany({ orderBy: { sortOrder: 'asc' }, take: 8 });
        for (const w of WORKERS) {
            if (await prisma.user.findUnique({ where: { phone: w.phone } }))
                continue;
            const user = await addUser(w.phone, w.name);
            const { provider } = await providers.apply(user.id, {
                ...w,
                about: 'Made-up worker for testing.',
                addressLine: 'Main Road (demo address)',
                experienceYears: 5,
                categoryIds: kinds.map((k) => k.id),
            });
            await providers.decide(owner.id, provider.id, { status: 'approved', idChecked: true });
        }
        console.warn('Demo data ready. Test code logins: seller +919999900011, worker +919999900021.');
    }
    finally {
        await app.close();
    }
}
main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
//# sourceMappingURL=demo.js.map