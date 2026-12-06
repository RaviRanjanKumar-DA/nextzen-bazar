import { Inject, Injectable } from '@nestjs/common';
import {
  APP_NAME,
  SUPPORT_PHONE,
  contactSettingsSchema,
  type ContactSettings,
  type SiteInfo,
} from '@nextzen/shared';
import type Redis from 'ioredis';
import { MaintenanceService } from '../access/maintenance.service';
import { AuditService } from '../audit/audit.service';
import { loadEnv } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { ModulesService } from './modules.service';

const KEY = 'site.contact';
const CACHE = 'site:info';
const DEFAULTS: ContactSettings = {
  phone: `+91${SUPPORT_PHONE}`,
  whatsapp: `+91${SUPPORT_PHONE}`,
};

/** Unset fields are left out (so defaults apply and the public payload stays small). */
const dropEmpty = (v: object) =>
  Object.fromEntries(
    Object.entries(v).filter(
      ([, x]) => x !== '' && x !== undefined && !(Array.isArray(x) && !x.length),
    ),
  );

/** Business contact details and social links (public), editable by admins. */
@Injectable()
export class SiteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly maintenance: MaintenanceService,
    private readonly modules: ModulesService,
  ) {}

  async contact(): Promise<ContactSettings> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: KEY } });
    const parsed = contactSettingsSchema.safeParse(row?.value ?? {});
    return { ...DEFAULTS, ...(parsed.success ? dropEmpty(parsed.data) : {}) };
  }

  async info(): Promise<SiteInfo> {
    const cached = await this.redis.get(CACHE);
    if (cached) return JSON.parse(cached) as SiteInfo;
    const info: SiteInfo = {
      name: APP_NAME,
      logoUrl: `${loadEnv().WEB_URL}/brand/logo.png`,
      contact: await this.contact(),
      maintenance: await this.maintenance.get(),
      cities: await this.modules.cityModules(),
    };
    // Short cache: maintenance/module changes also clear it straight away.
    await this.redis.set(CACHE, JSON.stringify(info), 'EX', 60);
    return info;
  }

  async updateContact(actorId: string, value: ContactSettings): Promise<ContactSettings> {
    const before = await this.contact();
    const clean = dropEmpty(value);
    await this.prisma.$transaction(async (tx) => {
      await tx.appSetting.upsert({
        where: { key: KEY },
        update: { value: clean, updatedBy: actorId },
        create: { key: KEY, value: clean, updatedBy: actorId },
      });
      await this.audit.record(
        {
          action: 'settings.contact.update',
          entityType: 'setting',
          entityId: KEY,
          before,
          after: clean,
        },
        tx,
      );
    });
    await this.redis.del(CACHE);
    return this.contact();
  }
}
