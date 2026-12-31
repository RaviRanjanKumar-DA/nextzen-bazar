import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Prisma, ServiceProvider } from '@prisma/client';
import {
  istStartOfDay,
  type Paged,
  type PhotoDecision,
  type ProviderDecision,
  type ProviderProfile,
  type ProviderStats,
  type ProviderView,
  type VendorStatus,
} from '@nextzen/shared';
import { AccessService } from '../access/access.service';
import { AlertsService } from '../alerts/alerts.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { FilesService, WORKER_PHOTO } from '../files/files.module';
import { BookingsService } from './bookings.service';
import { average, ServiceCatalogService } from './service-catalog.service';

const include = {
  city: true,
  skills: { include: { category: true }, orderBy: { category: { sortOrder: 'asc' } } },
} satisfies Prisma.ServiceProviderInclude;
type Row = Prisma.ServiceProviderGetPayload<{ include: typeof include }>;
type Mine = { provider: ProviderView | null };

const view = (p: Row): ProviderView => ({
  id: p.id,
  name: p.name,
  about: p.about,
  phone: p.phone,
  city: p.city.slug,
  cityNameEn: p.city.nameEn,
  cityNameHi: p.city.nameHi,
  addressLine: p.addressLine,
  pincode: p.pincode,
  experienceYears: p.experienceYears,
  skills: p.skills.map(({ category: c }) => ({
    id: c.id,
    nameEn: c.nameEn,
    nameHi: c.nameHi,
    icon: c.icon,
  })),
  status: p.status,
  statusReason: p.statusReason,
  isOnline: p.isOnline,
  rating: average(p.ratingSum, p.ratingCount),
  ratingCount: p.ratingCount,
  jobsDone: p.jobsDone,
  createdAt: p.createdAt.toISOString(),
  photoId: p.photoFileId,
  photoChecked: !!p.photoCheckedAt,
});

/** Workers: applying, the ID check and approval by staff, and their own numbers. */
@Injectable()
export class ProvidersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly audit: AuditService,
    private readonly alerts: AlertsService,
    private readonly catalog: ServiceCatalogService,
    private readonly bookings: BookingsService,
    private readonly files: FilesService,
  ) {}

  async mine(userId: string): Promise<Mine> {
    const p = await this.prisma.serviceProvider.findUnique({ where: { userId }, include });
    return { provider: p && view(p) };
  }

  /** The caller, as an approved worker. A suspended one can no longer see or change any job. */
  async require(userId: string): Promise<ServiceProvider> {
    const p = await this.prisma.serviceProvider.findUnique({ where: { userId } });
    if (!p) throw new NotFoundException('You have not joined as a worker yet');
    if (p.status !== 'approved')
      throw new ForbiddenException('Your work account is not active. Please contact support.');
    return p;
  }

  /** First application, a corrected one after rejection, or an edit by an approved worker. */
  async apply(userId: string, b: ProviderProfile): Promise<Mine> {
    const { city: slug, categoryIds, ...rest } = b;
    const city = await this.catalog.city(slug);
    if (!city) throw new BadRequestException('We are not in this city yet');
    const ids = [...new Set(categoryIds)];
    const old = await this.prisma.serviceProvider.findUnique({ where: { userId }, include });
    if (old?.status === 'suspended')
      throw new ForbiddenException('Your work account is suspended. Please contact support.');
    if (old?.status === 'approved') {
      // Staff checked the ID for this name, city and kind of work.
      const had = new Set(old.skills.map((s) => s.categoryId));
      if (old.name !== b.name || old.cityId !== city.id || ids.some((i) => !had.has(i)))
        throw new BadRequestException('Please call support to change your name, city or work');
    }
    await this.checkCategories(ids);
    const data = {
      ...rest,
      about: b.about ?? null,
      cityId: city.id,
      ...(old?.status === 'rejected' ? { status: 'pending' as const, statusReason: null } : {}),
    };
    await this.prisma.$transaction(async (tx) => {
      const p = old
        ? await tx.serviceProvider.update({ where: { id: old.id }, data })
        : await tx.serviceProvider.create({ data: { ...data, userId } });
      await this.setSkills(tx, p.id, ids);
      await this.audit.record(
        {
          action: old ? 'provider.update' : 'provider.apply',
          entityType: 'provider',
          entityId: p.id,
          before: old ? view(old) : undefined,
          after: b,
        },
        tx,
      );
      if (!old || old.status === 'rejected')
        await this.alerts.add(tx, 'staff_worker', await this.alerts.staff(tx, 'kyc.approve'), {
          path: '/admin/providers',
          vars: { name: b.name },
          by: userId,
        });
    });
    return this.mine(userId);
  }

  private async checkCategories(ids: string[]): Promise<void> {
    const found = await this.prisma.serviceCategory.count({
      where: { id: { in: ids }, isActive: true },
    });
    if (found !== ids.length) throw new BadRequestException('Choose the kind of work again');
  }

  private async setSkills(tx: Prisma.TransactionClient, providerId: string, ids: string[]) {
    await tx.providerSkill.deleteMany({ where: { providerId } });
    await tx.providerSkill.createMany({
      data: ids.map((categoryId) => ({ providerId, categoryId })),
    });
  }

  /** A new face photo. Customers see it only after staff compared it with the ID. */
  async setPhoto(userId: string, data: unknown): Promise<Mine> {
    const p = await this.prisma.serviceProvider.findUnique({ where: { userId } });
    if (!p) throw new NotFoundException('Send your application first');
    if (p.status === 'suspended')
      throw new ForbiddenException('Your work account is suspended. Please contact support.');
    const file = await this.files.saveImage(userId, data, WORKER_PHOTO);
    await this.prisma.$transaction(async (tx) => {
      await this.changePhoto(tx, p, file.id);
      await this.audit.record(
        { action: 'provider.photo', entityType: 'provider', entityId: p.id, after: file },
        tx,
      );
      // An application is on the staff's list already.
      if (p.status === 'approved')
        await this.alerts.add(tx, 'staff_photo', await this.alerts.staff(tx, 'kyc.approve'), {
          path: '/admin/providers?photo=1',
          vars: { name: p.name },
          by: userId,
        });
    });
    return this.mine(userId);
  }

  async decidePhoto(id: string, d: PhotoDecision): Promise<ProviderView> {
    await this.prisma.$transaction(async (tx) => {
      const p = await tx.serviceProvider.findUnique({ where: { id } });
      if (!p) throw new NotFoundException('Worker not found');
      if (p.photoFileId !== d.photoId)
        throw new BadRequestException('The worker sent another photo. Please look again.');
      if (d.ok)
        await tx.serviceProvider.update({ where: { id }, data: { photoCheckedAt: new Date() } });
      else {
        await this.changePhoto(tx, p, null);
        await this.alerts.add(tx, 'work_photo', p.userId, { path: '/provider/settings' });
      }
      await this.audit.record(
        { action: 'provider.photo.check', entityType: 'provider', entityId: id, after: d },
        tx,
      );
    });
    return view(await this.prisma.serviceProvider.findUniqueOrThrow({ where: { id }, include }));
  }

  private async changePhoto(tx: Prisma.TransactionClient, p: ServiceProvider, to: string | null) {
    await tx.serviceProvider.update({
      where: { id: p.id },
      data: { photoFileId: to, photoCheckedAt: null },
    });
    if (p.photoFileId)
      await tx.file.update({ where: { id: p.photoFileId }, data: { deletedAt: new Date() } });
  }

  async setOnline(userId: string, isOnline: boolean): Promise<Mine> {
    const { id } = await this.require(userId);
    await this.prisma.serviceProvider.update({ where: { id }, data: { isOnline } });
    return this.mine(userId);
  }

  async stats(p: ServiceProvider): Promise<ProviderStats> {
    const today = istStartOfDay();
    const month = new Date(today.getTime() - 29 * 86_400_000);
    const sum = (gte: Date) =>
      this.prisma.booking.aggregate({
        where: { providerId: p.id, status: 'completed', completedAt: { gte } },
        _count: true,
        _sum: { totalPaise: true, commissionPaise: true },
      });
    const [open, upcoming, day, days30] = await Promise.all([
      this.bookings.openJobs(p),
      this.prisma.booking.count({
        where: { providerId: p.id, status: { in: ['assigned', 'on_the_way', 'in_progress'] } },
      }),
      sum(today),
      sum(month),
    ]);
    const net = (a: typeof day) => (a._sum.totalPaise ?? 0) - (a._sum.commissionPaise ?? 0);
    return {
      newJobs: open.length,
      upcoming,
      doneToday: day._count,
      earnedTodayPaise: net(day),
      earned30dPaise: net(days30),
      commission30dPaise: days30._sum.commissionPaise ?? 0,
    };
  }

  // ─── Staff ───

  async adminList(q: {
    status?: VendorStatus;
    photo?: string;
    q?: string;
    page: number;
    pageSize: number;
  }): Promise<Paged<ProviderView>> {
    const text = q.q ? { contains: q.q, mode: 'insensitive' as const } : undefined;
    const where: Prisma.ServiceProviderWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.photo ? { photoFileId: { not: null }, photoCheckedAt: null } : {}),
      ...(text ? { OR: [{ name: text }, { phone: text }] } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.serviceProvider.count({ where }),
      this.prisma.serviceProvider.findMany({
        where,
        include,
        orderBy: { createdAt: 'desc' },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return { items: rows.map(view), total, page: q.page, pageSize: q.pageSize };
  }

  async decide(actorId: string, id: string, d: ProviderDecision): Promise<ProviderView> {
    const p = await this.prisma.serviceProvider.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('Worker not found');
    if (p.userId === actorId && !(await this.access.get(actorId))?.roles.includes('super_admin'))
      throw new ForbiddenException('You cannot approve yourself');
    if (d.status === 'suspended' && p.status !== 'approved')
      throw new BadRequestException('Only an active worker can be suspended');
    if (d.status === 'rejected' && p.status !== 'pending')
      throw new BadRequestException('Only a new application can be rejected');
    const saved = await this.prisma.$transaction(async (tx) => {
      if (d.status === 'approved') {
        const role = await tx.role.findUniqueOrThrow({ where: { key: 'service_provider' } });
        await tx.userRole.upsert({
          where: { userId_roleId: { userId: p.userId, roleId: role.id } },
          update: {},
          create: { userId: p.userId, roleId: role.id, grantedBy: actorId },
        });
      }
      // Suspend first, then take the jobs back, under the city's lock: no new job slips in between.
      await this.bookings.lockCity(tx, p.cityId);
      const now = new Date();
      const row = await tx.serviceProvider.update({
        where: { id },
        data: {
          status: d.status,
          statusReason: d.status === 'approved' ? null : d.reason,
          ...(d.status === 'approved'
            ? {
                idCheckedAt: now,
                ...(p.approvedAt ? {} : { approvedAt: now }),
                // Only the photo that staff had on the screen.
                ...(p.photoFileId && d.photoId === p.photoFileId ? { photoCheckedAt: now } : {}),
              }
            : {}),
        },
        include,
      });
      if (d.status === 'suspended') await this.bookings.releaseAll(tx, id, actorId);
      await this.audit.record(
        {
          action: `provider.${d.status}`,
          entityType: 'provider',
          entityId: id,
          before: { status: p.status },
          after: d,
        },
        tx,
      );
      await this.alerts.add(tx, `work_${d.status}`, p.userId, { path: '/provider' });
      return row;
    });
    await this.access.invalidate(p.userId);
    return view(saved);
  }

  async adminSkills(id: string, categoryIds: string[]): Promise<ProviderView> {
    const old = await this.prisma.serviceProvider.findUnique({ where: { id }, include });
    if (!old) throw new NotFoundException('Worker not found');
    const ids = [...new Set(categoryIds)];
    await this.checkCategories(ids);
    await this.prisma.$transaction(async (tx) => {
      await this.setSkills(tx, id, ids);
      await this.audit.record(
        {
          action: 'provider.skills',
          entityType: 'provider',
          entityId: id,
          before: old.skills.map((s) => s.category.nameEn),
          after: { categoryIds: ids },
        },
        tx,
      );
    });
    return view(await this.prisma.serviceProvider.findUniqueOrThrow({ where: { id }, include }));
  }
}
