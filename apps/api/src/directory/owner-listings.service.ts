import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  MAX_OWN_LISTINGS,
  type AdminListingView,
  type DirectoryAdminQuery,
  type DirectoryDecision,
  type OwnListing,
  type OwnListingOptions,
  type OwnListingView,
  type Paged,
} from '@nextzen/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { categoryInfo, item } from './directory.service';
import { searchText, searchTokens } from './search-text';

const PAGE = 20;
const include = {
  category: true,
  city: true,
  submittedBy: { select: { name: true, phone: true } },
} satisfies Prisma.DirectoryListingInclude;
type Row = Prisma.DirectoryListingGetPayload<{ include: typeof include }>;

const view = (r: Row): OwnListingView => ({
  ...item(r),
  city: { slug: r.city.slug, nameEn: r.city.nameEn, nameHi: r.city.nameHi },
  status: r.status,
  statusReason: r.statusReason,
  createdAt: r.createdAt.toISOString(),
});

/** Free listings from shop owners, and the staff who approve them. */
@Injectable()
export class OwnerListingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async mine(userId: string): Promise<OwnListingView[]> {
    const rows = await this.prisma.directoryListing.findMany({
      where: { submittedById: userId },
      include,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(view);
  }

  async options(): Promise<OwnListingOptions> {
    const [cities, areas, categories] = await Promise.all([
      this.prisma.city.findMany({ where: { isActive: true }, orderBy: { nameEn: 'asc' } }),
      this.prisma.directoryListing.groupBy({
        by: ['cityId', 'areaEn', 'areaHi'],
        where: { status: 'published', areaEn: { not: null } },
        orderBy: { areaEn: 'asc' },
      }),
      this.prisma.directoryCategory.findMany({ orderBy: { sortOrder: 'asc' } }),
    ]);
    return {
      cities: cities.map((c) => ({
        slug: c.slug,
        nameEn: c.nameEn,
        nameHi: c.nameHi,
        areas: areas
          .filter((a) => a.cityId === c.id)
          .map((a) => ({ nameEn: a.areaEn!, nameHi: a.areaHi ?? a.areaEn! })),
      })),
      categories: categories.map(categoryInfo),
    };
  }

  /** New listing, or a correction. Either way staff check it before it is public. */
  async save(userId: string, b: OwnListing, id?: string): Promise<OwnListingView> {
    const [city, category, old] = await Promise.all([
      this.prisma.city.findFirst({ where: { slug: b.city, isActive: true } }),
      this.prisma.directoryCategory.findUnique({ where: { slug: b.category } }),
      id ? this.prisma.directoryListing.findFirst({ where: { id, submittedById: userId } }) : null,
    ]);
    if (id && !old) throw new NotFoundException('Listing not found');
    if (old?.status === 'hidden')
      throw new ForbiddenException('This listing was removed. Please contact support.');
    if (!city) throw new BadRequestException('We are not in this city yet');
    if (!category) throw new BadRequestException('Choose a type from the list');
    if (!old) {
      const count = await this.prisma.directoryListing.count({ where: { submittedById: userId } });
      if (count >= MAX_OWN_LISTINGS)
        throw new BadRequestException(`You can add up to ${MAX_OWN_LISTINGS} listings`);
    }
    const area = b.area
      ? await this.prisma.directoryListing.findFirst({
          where: { cityId: city.id, areaEn: b.area, status: 'published' },
          select: { areaEn: true, areaHi: true },
        })
      : null;
    const data = {
      cityId: city.id,
      categoryId: category.id,
      name: b.name,
      address: b.address,
      areaEn: area?.areaEn ?? null,
      areaHi: area?.areaHi ?? null,
      pincode: b.pincode,
      phone: b.phone,
      lat: b.location?.lat ?? null,
      lng: b.location?.lng ?? null,
      status: 'pending' as const,
      statusReason: null,
      reviewedAt: null,
      searchText: searchText(
        b.name,
        area?.areaEn,
        area?.areaHi,
        b.address,
        b.pincode,
        category.nameEn,
        category.nameHi,
        category.keywords,
      ),
    };
    const row = await this.prisma.$transaction(async (tx) => {
      const saved = old
        ? await tx.directoryListing.update({ where: { id: old.id }, data, include })
        : await tx.directoryListing.create({
            data: {
              ...data,
              submittedById: userId,
              source: 'owner',
              sourceId: randomUUID(),
              provider: 'owner',
              license: 'owner-submitted',
            },
            include,
          });
      await this.record(tx, old ? 'directory.update' : 'directory.add', saved.id, old, data);
      return saved;
    });
    return view(row);
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.directoryListing.deleteMany({
        where: { id, submittedById: userId },
      });
      if (!count) throw new NotFoundException('Listing not found');
      await this.record(tx, 'directory.delete', id);
    });
  }

  async adminList(q: DirectoryAdminQuery): Promise<Paged<AdminListingView>> {
    const digits = q.q?.replace(/\D/g, '') ?? '';
    const where: Prisma.DirectoryListingWhereInput = {
      status: q.status,
      ...(q.city ? { city: { slug: q.city } } : {}),
      ...(q.q
        ? {
            OR: [
              { AND: searchTokens(q.q).map((t) => ({ searchText: { contains: ` ${t}` } })) },
              ...(digits.length >= 6 ? [{ phone: { contains: digits.slice(-10) } }] : []),
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.directoryListing.count({ where }),
      this.prisma.directoryListing.findMany({
        where,
        include,
        orderBy: [
          q.status === 'pending' ? { updatedAt: 'asc' } : { updatedAt: 'desc' },
          { id: 'asc' },
        ],
        skip: (q.page - 1) * PAGE,
        take: PAGE,
      }),
    ]);
    const items = await Promise.all(
      rows.map(async (r) => ({
        ...view(r),
        source: r.source,
        updatedAt: r.updatedAt.toISOString(),
        submittedBy: r.submittedBy,
        similar: r.status === 'pending' ? await this.similar(r) : [],
      })),
    );
    return { items, total, page: q.page, pageSize: PAGE };
  }

  async decide(id: string, d: DirectoryDecision): Promise<{ status: DirectoryDecision['status'] }> {
    const old = await this.prisma.directoryListing.findUnique({ where: { id } });
    if (!old) throw new NotFoundException('Listing not found');
    if (d.status === 'rejected' && old.status !== 'pending')
      throw new BadRequestException('Only a waiting listing can be rejected');
    const data = {
      status: d.status,
      statusReason: d.status === 'published' ? null : d.reason,
      reviewedAt: new Date(),
    };
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.directoryListing.updateMany({
        where: { id, updatedAt: new Date(d.seen) },
        data,
      });
      if (!count) throw new ConflictException('This listing just changed. Please check it again.');
      await this.record(tx, `directory.${d.status}`, id, { status: old.status }, data);
    });
    return { status: d.status };
  }

  private similar(r: Row): Promise<AdminListingView['similar']> {
    return this.prisma.$queryRaw`
      SELECT id, name, address, phone, updated_at AS "updatedAt" FROM directory_listings
      WHERE city_id = ${r.cityId}::uuid AND status = 'published' AND id <> ${r.id}::uuid
        AND (phone = ${r.phone} OR similarity(lower(name), lower(${r.name})) > 0.45)
      ORDER BY (phone IS NOT DISTINCT FROM ${r.phone}) DESC,
        similarity(lower(name), lower(${r.name})) DESC
      LIMIT 3`;
  }

  private record(
    tx: Prisma.TransactionClient,
    action: string,
    entityId: string,
    before?: unknown,
    after?: unknown,
  ) {
    return this.audit.record(
      { action, entityType: 'directory_listing', entityId, before: before ?? undefined, after },
      tx,
    );
  }
}
