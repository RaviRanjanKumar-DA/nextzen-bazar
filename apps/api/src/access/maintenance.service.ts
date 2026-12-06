import { Inject, Injectable } from '@nestjs/common';
import { maintenanceSchema, type MaintenanceSettings } from '@nextzen/shared';
import type Redis from 'ioredis';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';

const KEY = 'maintenance';
const CACHE = 'site:maintenance';
export const MAINTENANCE_DEFAULT: MaintenanceSettings = {
  enabled: false,
  message: {
    hi: 'हम ऐप को बेहतर बना रहे हैं। कृपया थोड़ी देर बाद फिर आएँ।',
    en: 'We are improving the app. Please come back in a little while.',
  },
};

/** Maintenance switch: when on, customers see a friendly message; staff keep working. */
@Injectable()
export class MaintenanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async get(): Promise<MaintenanceSettings> {
    const cached = await this.redis.get(CACHE);
    if (cached) return JSON.parse(cached) as MaintenanceSettings;
    const row = await this.prisma.appSetting.findUnique({ where: { key: KEY } });
    const parsed = maintenanceSchema.safeParse(row?.value);
    const value = parsed.success
      ? {
          enabled: parsed.data.enabled,
          message: {
            hi: parsed.data.message.hi || MAINTENANCE_DEFAULT.message.hi,
            en: parsed.data.message.en || MAINTENANCE_DEFAULT.message.en,
          },
        }
      : MAINTENANCE_DEFAULT;
    await this.redis.set(CACHE, JSON.stringify(value), 'EX', 30);
    return value;
  }

  async update(actorId: string, value: MaintenanceSettings): Promise<MaintenanceSettings> {
    const before = await this.get();
    await this.prisma.$transaction(async (tx) => {
      await tx.appSetting.upsert({
        where: { key: KEY },
        update: { value, updatedBy: actorId },
        create: { key: KEY, value, updatedBy: actorId },
      });
      await this.audit.record(
        {
          action: value.enabled ? 'settings.maintenance.on' : 'settings.maintenance.off',
          entityType: 'setting',
          entityId: KEY,
          before,
          after: value,
        },
        tx,
      );
    });
    await this.redis.del(CACHE, 'site:info');
    return this.get();
  }
}
