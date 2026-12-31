import { Injectable } from '@nestjs/common';
import type { ShopSettings } from '@nextzen/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

/** Setting key and fallback for each field (keys are shared with the seed). */
const FIELDS: { [K in keyof ShopSettings]: [key: string, fallback: ShopSettings[K]] } = {
  commissionPercent: ['commission.default_percent', 10],
  deliveryPaise: ['delivery.fee_paise', 3000],
  freeDeliveryAbovePaise: ['delivery.free_above_paise', 49900],
  codEnabled: ['cod.enabled', true],
  codMaxPaise: ['cod.max_order_paise', 500000],
  onlineEnabled: ['online.enabled', true],
  returnDays: ['returns.days', 7],
};
const names = Object.keys(FIELDS) as (keyof ShopSettings)[];

/** Money rules of the shop: commission, delivery fee, cash-on-delivery limit. */
@Injectable()
export class ShopSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async get(): Promise<ShopSettings> {
    const rows = await this.prisma.appSetting.findMany({
      where: { key: { in: names.map((n) => FIELDS[n][0]) } },
    });
    const saved = new Map(rows.map((r) => [r.key, r.value]));
    return Object.fromEntries(
      names.map((n) => {
        const [key, fallback] = FIELDS[n];
        const v = saved.get(key);
        return [n, typeof v === typeof fallback ? v : fallback];
      }),
    ) as unknown as ShopSettings;
  }

  async update(actorId: string, value: ShopSettings): Promise<ShopSettings> {
    const before = await this.get();
    await this.prisma.$transaction(async (tx) => {
      for (const n of names) {
        const key = FIELDS[n][0];
        const data = { value: value[n], updatedBy: actorId };
        await tx.appSetting.upsert({ where: { key }, update: data, create: { key, ...data } });
      }
      await this.audit.record(
        {
          action: 'settings.shop.update',
          entityType: 'setting',
          entityId: 'shop',
          before,
          after: value,
        },
        tx,
      );
    });
    return this.get();
  }
}
