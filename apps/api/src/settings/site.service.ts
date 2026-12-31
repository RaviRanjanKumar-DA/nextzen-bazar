import { Inject, Injectable } from '@nestjs/common';
import {
  APP_NAME,
  LEGAL_DEFAULTS,
  SUPPORT_PHONE,
  contactSettingsSchema,
  legalSettingsSchema,
  type ContactSettings,
  type LegalSettings,
  type SiteInfo,
} from '@nextzen/shared';
import type Redis from 'ioredis';
import { MaintenanceService } from '../access/maintenance.service';
import { AuditService } from '../audit/audit.service';
import { loadEnv } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { OtpService } from '../auth/otp.service';
import { ModulesService } from './modules.service';

const KEY = 'site.contact';
const CACHE = 'site:info';
const LEGAL_KEY = 'site.legal';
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
    private readonly otp: OtpService,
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
      legal: await this.legal(),
      cities: await this.modules.cityModules(),
      loginBy: await this.otp.via(),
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

  /** Seller details + grievance officer. Blank fields fall back to the defaults. */
  async legal(): Promise<LegalSettings> {
    const row = await this.prisma.appSetting.findUnique({ where: { key: LEGAL_KEY } });
    const parsed = legalSettingsSchema.safeParse(row?.value ?? {});
    const v = parsed.success ? parsed.data : legalSettingsSchema.parse({});
    const pick = <T extends object>(val: T, def: T): T =>
      Object.fromEntries(
        Object.entries(def).map(([k, d]) => [k, (val as Record<string, unknown>)[k] || d]),
      ) as T;
    return { ...pick(v, LEGAL_DEFAULTS), grievance: pick(v.grievance, LEGAL_DEFAULTS.grievance) };
  }

  async updateLegal(actorId: string, value: LegalSettings): Promise<LegalSettings> {
    const before = await this.legal();
    await this.prisma.$transaction(async (tx) => {
      await tx.appSetting.upsert({
        where: { key: LEGAL_KEY },
        update: { value, updatedBy: actorId },
        create: { key: LEGAL_KEY, value, updatedBy: actorId },
      });
      await this.audit.record(
        {
          action: 'settings.legal.update',
          entityType: 'setting',
          entityId: LEGAL_KEY,
          before,
          after: value,
        },
        tx,
      );
    });
    await this.redis.del(CACHE);
    return this.legal();
  }
}
