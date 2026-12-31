import { randomBytes } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma, Service, ServiceCategory } from '@prisma/client';
import {
  slugify,
  type AdminServiceCategory,
  type CategoryInput,
  type ServiceCategoryCard,
  type ServiceCategoryView,
  type ServiceData,
  type ServiceSettings,
  type ServiceView,
} from '@nextzen/shared';
import { AuditService } from '../audit/audit.service';
import { cityWithModule } from '../common/city-module';
import { PrismaService } from '../prisma/prisma.service';

/** Setting key and fallback for each field (keys are shared with the seed). */
const FIELDS: { [K in keyof ServiceSettings]: [key: string, fallback: ServiceSettings[K]] } = {
  commissionPercent: ['services.commission_percent', 10],
  openHour: ['services.open_hour', 8],
  closeHour: ['services.close_hour', 20],
  noticeHours: ['services.notice_hours', 2],
};
const names = Object.keys(FIELDS) as (keyof ServiceSettings)[];

const serviceView = (s: Service): ServiceView => ({
  id: s.id,
  nameEn: s.nameEn,
  nameHi: s.nameHi,
  detailsEn: s.detailsEn,
  detailsHi: s.detailsHi,
  pricePaise: s.pricePaise,
  minutes: s.minutes,
});

/** Rating to one decimal; null = not rated yet. */
export const average = (sum: number, count: number) =>
  count ? Math.round((sum / count) * 10) / 10 : null;

/** Workers customers can get right now. */
export const taking = (cityId?: string) =>
  ({
    status: 'approved',
    isOnline: true,
    ...(cityId ? { cityId } : {}),
  }) satisfies Prisma.ServiceProviderWhereInput;

/** What can be booked, at which price, and the staff screens to change it. */
@Injectable()
export class ServiceCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  city(slug: string, db: Prisma.TransactionClient = this.prisma) {
    return cityWithModule(db, slug, 'home_services');
  }

  private card(
    c: ServiceCategory & { services: Service[]; _count: { providers: number } },
  ): ServiceCategoryCard {
    return {
      id: c.id,
      slug: c.slug,
      nameEn: c.nameEn,
      nameHi: c.nameHi,
      icon: c.icon,
      fromPaise: c.services.length ? Math.min(...c.services.map((s) => s.pricePaise)) : null,
      workers: c._count.providers,
    };
  }

  /** Empty when home services are switched off in this city. */
  async categories(citySlug: string): Promise<ServiceCategoryCard[]> {
    const city = await this.city(citySlug);
    if (!city) return [];
    const rows = await this.prisma.serviceCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      include: {
        services: { where: { isActive: true } },
        _count: { select: { providers: { where: { provider: taking(city.id) } } } },
      },
    });
    return rows.map((c) => this.card(c));
  }

  async category(slug: string, citySlug: string): Promise<ServiceCategoryView> {
    const city = await this.city(citySlug);
    const c =
      city &&
      (await this.prisma.serviceCategory.findFirst({
        where: { slug, isActive: true },
        include: {
          services: {
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
          },
          _count: { select: { providers: { where: { provider: taking(city.id) } } } },
        },
      }));
    if (!c) throw new NotFoundException('Service not found');
    const rated = { categoryId: c.id, rating: { not: null } };
    const [sum, reviews] = await Promise.all([
      this.prisma.booking.aggregate({ where: rated, _avg: { rating: true }, _count: true }),
      this.prisma.booking.findMany({
        where: rated,
        orderBy: { ratedAt: 'desc' },
        take: 10,
        select: {
          id: true,
          rating: true,
          comment: true,
          ratedAt: true,
          customer: { select: { name: true } },
        },
      }),
    ]);
    return {
      ...this.card(c),
      services: c.services.map(serviceView),
      rating: sum._avg.rating ? Math.round(sum._avg.rating * 10) / 10 : null,
      ratingCount: sum._count,
      reviews: reviews.map((r) => ({
        id: r.id,
        rating: r.rating!,
        comment: r.comment,
        author: r.customer.name?.split(' ')[0] ?? '', // first name only
        createdAt: r.ratedAt!.toISOString(),
      })),
    };
  }

  // ─── Settings ───

  async settings(): Promise<ServiceSettings> {
    const rows = await this.prisma.appSetting.findMany({
      where: { key: { in: names.map((n) => FIELDS[n][0]) } },
    });
    const saved = new Map(rows.map((r) => [r.key, r.value]));
    return Object.fromEntries(
      names.map((n) => {
        const [key, fallback] = FIELDS[n];
        const v = saved.get(key);
        return [n, typeof v === 'number' ? v : fallback];
      }),
    ) as unknown as ServiceSettings;
  }

  async saveSettings(actorId: string, value: ServiceSettings): Promise<ServiceSettings> {
    const before = await this.settings();
    await this.prisma.$transaction(async (tx) => {
      for (const n of names) {
        const key = FIELDS[n][0];
        const data = { value: value[n], updatedBy: actorId };
        await tx.appSetting.upsert({ where: { key }, update: data, create: { key, ...data } });
      }
      await this.audit.record(
        {
          action: 'settings.services.update',
          entityType: 'setting',
          entityId: 'services',
          before,
          after: value,
        },
        tx,
      );
    });
    return this.settings();
  }

  // ─── Staff ───

  async adminList(): Promise<AdminServiceCategory[]> {
    const rows = await this.prisma.serviceCategory.findMany({
      orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
      include: {
        services: { orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }] },
        _count: { select: { providers: { where: { provider: { status: 'approved' } } } } },
      },
    });
    return rows.map(({ _count, services, ...c }) => ({
      ...c,
      workers: _count.providers,
      services: services.map((s) => ({
        ...serviceView(s),
        categoryId: s.categoryId,
        sortOrder: s.sortOrder,
        isActive: s.isActive,
      })),
    }));
  }

  async saveCategory(b: Required<CategoryInput>, id?: string): Promise<AdminServiceCategory[]> {
    const old = id ? await this.prisma.serviceCategory.findUnique({ where: { id } }) : null;
    if (id && !old) throw new NotFoundException('Category not found');
    await this.prisma.$transaction(async (tx) => {
      const base = slugify(b.nameEn, 50) || 'service';
      const taken = !old && (await tx.serviceCategory.findUnique({ where: { slug: base } }));
      const slug = taken ? `${base}-${randomBytes(2).toString('hex')}` : base;
      // The slug is part of public links, so renaming never changes it.
      const c = old
        ? await tx.serviceCategory.update({ where: { id: old.id }, data: b })
        : await tx.serviceCategory.create({ data: { ...b, slug } });
      await this.audit.record(
        {
          action: old ? 'service_category.update' : 'service_category.create',
          entityType: 'service_category',
          entityId: c.id,
          before: old ?? undefined,
          after: b,
        },
        tx,
      );
    });
    return this.adminList();
  }

  async saveService(b: ServiceData, id?: string): Promise<AdminServiceCategory[]> {
    const [old, category] = await Promise.all([
      id ? this.prisma.service.findUnique({ where: { id } }) : null,
      this.prisma.serviceCategory.findUnique({ where: { id: b.categoryId } }),
    ]);
    if (id && !old) throw new NotFoundException('Service not found');
    if (!category) throw new BadRequestException('Choose a category');
    const data = { ...b, detailsEn: b.detailsEn ?? null, detailsHi: b.detailsHi ?? null };
    await this.prisma.$transaction(async (tx) => {
      const s = old
        ? await tx.service.update({ where: { id: old.id }, data })
        : await tx.service.create({
            data: {
              ...data,
              slug: `${slugify(b.nameEn, 70) || 'service'}-${randomBytes(3).toString('hex')}`,
            },
          });
      await this.audit.record(
        {
          action: old ? 'service.update' : 'service.create',
          entityType: 'service',
          entityId: s.id,
          before: old ?? undefined,
          after: data,
        },
        tx,
      );
    });
    return this.adminList();
  }
}
