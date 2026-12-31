"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seed = seed;
const client_1 = require("@prisma/client");
const shared_1 = require("@nextzen/shared");
const password_1 = require("../auth/password");
const env_1 = require("../config/env");
const seed_data_1 = require("./seed-data");
/** Idempotent seed: roles, permissions, Bihar cities, feature flags, templates, settings, first admin. */
async function seed(prisma, adminPhone, adminPassword) {
    // Permissions (remember which ones are new in this run)
    const existing = new Set((await prisma.permission.findMany({ select: { key: true } })).map((p) => p.key));
    const newPerms = new Set(Object.keys(seed_data_1.PERMISSIONS).filter((k) => !existing.has(k)));
    for (const [key, description] of Object.entries(seed_data_1.PERMISSIONS)) {
        await prisma.permission.upsert({
            where: { key },
            update: { description },
            create: { key, description },
        });
    }
    const perms = new Map((await prisma.permission.findMany()).map((p) => [p.key, p.id]));
    // Built-in roles. Admin edits are never reset: a role gets its default permissions when it is
    // first created; later runs only add permissions that are new to the catalogue.
    for (const r of seed_data_1.ROLES) {
        const found = await prisma.role.findUnique({ where: { key: r.key } });
        const role = found ??
            (await prisma.role.create({
                data: { key: r.key, name: r.name, description: r.description, isSystem: true },
            }));
        const keys = found ? r.permissions.filter((k) => newPerms.has(k)) : r.permissions;
        await prisma.rolePermission.createMany({
            data: keys.map((k) => {
                const permissionId = perms.get(k);
                if (!permissionId)
                    throw new Error(`Unknown permission ${k} in role ${r.key}`);
                return { roleId: role.id, permissionId };
            }),
            skipDuplicates: true,
        });
    }
    // Cities
    for (const c of seed_data_1.BIHAR_CITIES) {
        await prisma.city.upsert({
            where: { slug: c.slug },
            update: { nameEn: c.nameEn, nameHi: c.nameHi },
            create: { ...c, state: 'Bihar' },
        });
    }
    // Feature flags: global default off; the launch cities get their modules on.
    // (Prisma can't upsert on a unique key containing NULL, so global rows use find-or-create.)
    const pilotCities = await prisma.city.findMany({ where: { slug: { in: seed_data_1.PILOT.cities } } });
    for (const module of seed_data_1.MODULE_KEYS) {
        const global = await prisma.featureFlag.findFirst({ where: { module, cityId: null } });
        if (!global)
            await prisma.featureFlag.create({ data: { module, cityId: null, enabled: false } });
        for (const { id: cityId } of pilotCities)
            await prisma.featureFlag.upsert({
                where: { module_cityId: { module, cityId } },
                update: {},
                create: { module, cityId, enabled: seed_data_1.PILOT.modules.includes(module) },
            });
    }
    // Shop categories (names and order an admin has changed are kept)
    for (const [i, c] of shared_1.SHOP_CATEGORIES.entries())
        await prisma.category.upsert({
            where: { slug: c.slug },
            update: {},
            create: {
                ...c,
                sortOrder: (i + 1) * 10,
                returnable: !shared_1.NO_CHANGE_OF_MIND.includes(c.slug),
            },
        });
    // Home services catalogue (names, prices and minutes an admin has changed are kept)
    for (const [i, { services, ...c }] of shared_1.SERVICE_CATEGORIES.entries()) {
        const { id: categoryId } = await prisma.serviceCategory.upsert({
            where: { slug: c.slug },
            update: {},
            create: { ...c, sortOrder: (i + 1) * 10 },
        });
        for (const [j, s] of services.entries()) {
            const [slug, nameEn, nameHi, rupees, minutes, detailsEn, detailsHi] = s;
            await prisma.service.upsert({
                where: { slug },
                update: {},
                create: {
                    slug,
                    categoryId,
                    nameEn,
                    nameHi,
                    detailsEn,
                    detailsHi,
                    pricePaise: rupees * 100,
                    minutes,
                    sortOrder: (j + 1) * 10,
                },
            });
        }
    }
    // Notification templates
    for (const t of seed_data_1.TEMPLATES) {
        await prisma.notificationTemplate.upsert({
            where: { event_channel_locale: { event: t.event, channel: t.channel, locale: t.locale } },
            update: { subject: t.subject ?? null, body: t.body },
            create: { ...t },
        });
    }
    // App settings (don't overwrite values an admin has changed)
    for (const [key, value] of Object.entries(seed_data_1.SETTINGS)) {
        await prisma.appSetting.upsert({
            where: { key },
            update: {},
            create: { key, value: value },
        });
    }
    // Owner: Super Admin + Admin + customer, with wallet and phone identity
    const admin = await prisma.user.upsert({
        where: { phone: adminPhone },
        update: {},
        create: {
            phone: adminPhone,
            name: 'Ravi Kumar',
            locale: 'hi',
            phoneVerifiedAt: new Date(),
            referralCode: 'NZADMIN1',
            identities: { create: { provider: 'phone', providerId: adminPhone } },
            wallet: { create: {} },
        },
    });
    const roleIds = await prisma.role.findMany({
        where: { key: { in: ['super_admin', 'admin', 'customer'] } },
    });
    for (const role of roleIds) {
        await prisma.userRole.upsert({
            where: { userId_roleId: { userId: admin.id, roleId: role.id } },
            update: {},
            create: { userId: admin.id, roleId: role.id },
        });
    }
    // Default password only if none is set yet — a password changed in the app is never reset.
    if (adminPassword && !admin.passwordHash)
        await prisma.user.update({
            where: { id: admin.id },
            data: { passwordHash: await (0, password_1.hashPassword)(adminPassword), passwordSetAt: new Date() },
        });
}
/** CLI: `pnpm --filter @nextzen/api db:seed` */
if (require.main === module) {
    const env = (0, env_1.loadEnv)();
    const prisma = new client_1.PrismaClient({ datasourceUrl: env.DATABASE_URL });
    const adminPhone = process.env.SEED_ADMIN_PHONE ?? '+918851015209';
    seed(prisma, adminPhone, process.env.SEED_ADMIN_PASSWORD)
        .then(async () => {
        const counts = {
            roles: await prisma.role.count(),
            permissions: await prisma.permission.count(),
            cities: await prisma.city.count(),
            flags: await prisma.featureFlag.count(),
            templates: await prisma.notificationTemplate.count(),
            users: await prisma.user.count(),
        };
        console.warn('Seed complete:', counts);
    })
        .catch((e) => {
        console.error(e);
        process.exitCode = 1;
    })
        .finally(() => prisma.$disconnect());
}
//# sourceMappingURL=seed.js.map