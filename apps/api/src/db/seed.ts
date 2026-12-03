import { Prisma, PrismaClient } from '@prisma/client';
import { loadEnv } from '../config/env';
import {
  BIHAR_CITIES,
  MODULE_KEYS,
  PERMISSIONS,
  PILOT,
  ROLES,
  SETTINGS,
  TEMPLATES,
} from './seed-data';

/** Idempotent seed: roles, permissions, Bihar cities, feature flags, templates, settings, first admin. */
export async function seed(prisma: PrismaClient, adminPhone: string): Promise<void> {
  // Permissions
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await prisma.permission.upsert({
      where: { key },
      update: { description },
      create: { key, description },
    });
  }
  const perms = new Map((await prisma.permission.findMany()).map((p) => [p.key, p.id]));

  // Roles + their permissions (role permissions are reset to the catalogue on every seed)
  for (const r of ROLES) {
    const role = await prisma.role.upsert({
      where: { key: r.key },
      update: { name: r.name, description: r.description },
      create: { key: r.key, name: r.name, description: r.description },
    });
    await prisma.$transaction([
      prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
      prisma.rolePermission.createMany({
        data: r.permissions.map((k) => {
          const permissionId = perms.get(k);
          if (!permissionId) throw new Error(`Unknown permission ${k} in role ${r.key}`);
          return { roleId: role.id, permissionId };
        }),
      }),
    ]);
  }

  // Cities
  for (const c of BIHAR_CITIES) {
    await prisma.city.upsert({
      where: { slug: c.slug },
      update: { nameEn: c.nameEn, nameHi: c.nameHi },
      create: { ...c, state: 'Bihar' },
    });
  }

  // Feature flags: global default off; Bihar pilot city gets its modules on.
  // (Prisma can't upsert on a unique key containing NULL, so global rows use find-or-create.)
  const pilotCity = await prisma.city.findUniqueOrThrow({ where: { slug: PILOT.city } });
  for (const module of MODULE_KEYS) {
    const global = await prisma.featureFlag.findFirst({ where: { module, cityId: null } });
    if (!global)
      await prisma.featureFlag.create({ data: { module, cityId: null, enabled: false } });
    await prisma.featureFlag.upsert({
      where: { module_cityId: { module, cityId: pilotCity.id } },
      update: {},
      create: { module, cityId: pilotCity.id, enabled: PILOT.modules.includes(module) },
    });
  }

  // Notification templates
  for (const t of TEMPLATES) {
    await prisma.notificationTemplate.upsert({
      where: { event_channel_locale: { event: t.event, channel: t.channel, locale: t.locale } },
      update: { subject: t.subject ?? null, body: t.body },
      create: { ...t },
    });
  }

  // App settings (don't overwrite values an admin has changed)
  for (const [key, value] of Object.entries(SETTINGS)) {
    await prisma.appSetting.upsert({
      where: { key },
      update: {},
      create: { key, value: value as Prisma.InputJsonValue },
    });
  }

  // First admin (also a customer), with wallet and phone identity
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
  const roleIds = await prisma.role.findMany({ where: { key: { in: ['admin', 'customer'] } } });
  for (const role of roleIds) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: admin.id, roleId: role.id } },
      update: {},
      create: { userId: admin.id, roleId: role.id },
    });
  }
}

/** CLI: `pnpm --filter @nextzen/api db:seed` */
if (require.main === module) {
  const env = loadEnv();
  const prisma = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  const adminPhone = process.env.SEED_ADMIN_PHONE ?? '+918851015209';
  seed(prisma, adminPhone)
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
    .catch((e: unknown) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
