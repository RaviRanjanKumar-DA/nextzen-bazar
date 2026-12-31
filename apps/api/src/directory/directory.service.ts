import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type City, type DirectoryCategory, type DirectoryListing } from '@prisma/client';
import {
  DIRECTORY_PAGE_SIZE,
  type DirectoryCategoryInfo,
  type DirectoryCity,
  type DirectoryDetail,
  type DirectoryGroup,
  type DirectoryItem,
  type DirectoryQuery,
  type DirectoryResults,
  type DirectorySummary,
} from '@nextzen/shared';
import { PrismaService } from '../prisma/prisma.service';
import { searchTokens } from './search-text';

type Row = DirectoryListing & { category: DirectoryCategory };

export const categoryInfo = (c: DirectoryCategory): DirectoryCategoryInfo => ({
  slug: c.slug,
  group: c.group as DirectoryGroup,
  module: c.module,
  icon: c.icon,
  nameEn: c.nameEn,
  nameHi: c.nameHi,
});

export const item = (r: Row, distanceKm: number | null = null): DirectoryItem => ({
  id: r.id,
  name: r.name,
  category: categoryInfo(r.category),
  address: r.address,
  areaEn: r.areaEn,
  areaHi: r.areaHi,
  pincode: r.pincode,
  phone: r.phone,
  lat: r.lat === null ? null : Number(r.lat),
  lng: r.lng === null ? null : Number(r.lng),
  distanceKm,
});

/** Public search over real shops, services and places. Only published listings are ever returned. */
@Injectable()
export class DirectoryService {
  private strict?: Promise<boolean>;

  constructor(private readonly prisma: PrismaService) {}

  async cities(): Promise<DirectoryCity[]> {
    const rows = await this.prisma.city.findMany({
      where: { isActive: true, listings: { some: { status: 'published' } } },
      orderBy: { nameEn: 'asc' },
      include: { _count: { select: { listings: { where: { status: 'published' } } } } },
    });
    return rows.map((c) => ({
      slug: c.slug,
      nameEn: c.nameEn,
      nameHi: c.nameHi,
      total: c._count.listings,
    }));
  }

  async summary(slug: string): Promise<DirectorySummary> {
    const city = await this.city(slug);
    const where = { cityId: city.id, status: 'published' as const };
    const [categories, byCategory, areas] = await Promise.all([
      this.prisma.directoryCategory.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.prisma.directoryListing.groupBy({ by: ['categoryId'], where, _count: true }),
      this.prisma.directoryListing.groupBy({
        by: ['areaEn', 'areaHi'],
        where: { ...where, areaEn: { not: null } },
        _count: true,
      }),
    ]);
    const count = new Map(byCategory.map((r) => [r.categoryId, r._count]));
    return {
      slug: city.slug,
      nameEn: city.nameEn,
      nameHi: city.nameHi,
      total: byCategory.reduce((n, r) => n + r._count, 0),
      categories: categories
        .filter((c) => count.has(c.id))
        .map((c) => ({ ...categoryInfo(c), count: count.get(c.id)! })),
      areas: areas
        .map((a) => ({ nameEn: a.areaEn!, nameHi: a.areaHi ?? a.areaEn!, count: a._count }))
        .sort((a, b) => b.count - a.count),
    };
  }

  async search(slug: string, query: DirectoryQuery): Promise<DirectoryResults> {
    const city = await this.city(slug);
    const base = [Prisma.sql`l.city_id = ${city.id}::uuid`, Prisma.sql`l.status = 'published'`];
    if (query.category) base.push(Prisma.sql`c.slug = ${query.category}`);
    if (query.area) base.push(Prisma.sql`l.area_en = ${query.area}`);

    const tokens = query.q ? searchTokens(query.q) : [];
    // normalise() leaves only letters, marks and digits, so tokens hold no LIKE wildcards.
    const exact = tokens.map((t) => Prisma.sql`l.search_text LIKE ${`% ${t}%`}`);
    const found = await this.run([...base, ...exact], query, tokens);
    if (found.total || !tokens.length) return { ...found, fuzzy: false };

    // Nothing matched: try close spellings ("farmacy", "jwellers").
    const alike = (await this.hasStrict()) ? 'strict_word_similarity' : 'word_similarity';
    const close = tokens.map(
      (t) =>
        Prisma.sql`${Prisma.raw(alike)}(${t}, l.search_text) >= ${alike[0] === 's' ? 0.4 : 0.5}::real`,
    );
    const similar = await this.run([...base, ...close], query, tokens);
    return { ...similar, fuzzy: similar.total > 0 };
  }

  async detail(slug: string, id: string): Promise<DirectoryDetail> {
    const r = await this.prisma.directoryListing.findFirst({
      where: { id, status: 'published', city: { slug, isActive: true } },
      include: { category: true, city: true },
    });
    if (!r) throw new NotFoundException('Listing not found');
    return {
      ...item(r),
      website: r.website,
      city: { slug: r.city.slug, nameEn: r.city.nameEn, nameHi: r.city.nameHi },
      source: {
        dataset: r.source,
        provider: r.provider,
        license: r.license,
        updatedAt: r.sourceUpdatedAt?.toISOString().slice(0, 10) ?? null,
      },
    };
  }

  /** Whole-word comparing came with PostgreSQL 11; a server may still have version 10. */
  private hasStrict(): Promise<boolean> {
    this.strict ??= this.prisma.$queryRaw<{ ok: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'strict_word_similarity') AS ok`.then(
      (r) => r[0]!.ok,
      (e: unknown) => {
        this.strict = undefined;
        throw e;
      },
    );
    return this.strict;
  }

  private async city(slug: string): Promise<City> {
    const city = await this.prisma.city.findFirst({ where: { slug, isActive: true } });
    if (!city) throw new NotFoundException('City not found');
    return city;
  }

  private async run(
    where: Prisma.Sql[],
    { near, page }: DirectoryQuery,
    tokens: string[],
  ): Promise<Omit<DirectoryResults, 'fuzzy'>> {
    const distance = near
      ? Prisma.sql`111.2 * sqrt(power(l.lat::float8 - ${near.lat}::float8, 2)
          + power((l.lng::float8 - ${near.lng}::float8) * cos(radians(${near.lat}::float8)), 2))`
      : Prisma.sql`NULL::float8`;
    // Best first: words in the name, then in the category, then only in the address.
    const relevance = tokens.length
      ? Prisma.sql`(${Prisma.join(
          tokens.map(
            (t) => Prisma.sql`CASE
              WHEN ' ' || lower(l.name) || ' ' LIKE ${`% ${t} %`} THEN 4
              WHEN ' ' || lower(l.name) LIKE ${`% ${t}%`} THEN 3
              WHEN ' ' || lower(c.name_en || ' ' || c.name_hi || ' ' || c.keywords) LIKE ${`% ${t}%`} THEN 2
              ELSE 0 END`,
          ),
          ' + ',
        )})`
      : Prisma.sql`0`;
    const order = near ? Prisma.sql`distance ASC NULLS LAST` : Prisma.sql`relevance DESC`;
    const rows = await this.prisma.$queryRaw<
      { id: string; distance: number | null; total: number }[]
    >`
      SELECT l.id, ${distance} AS distance, ${relevance} AS relevance, (count(*) OVER ())::int AS total
      FROM directory_listings l JOIN directory_categories c ON c.id = l.category_id
      WHERE ${Prisma.join(where, ' AND ')}
      ORDER BY ${order}, (l.phone IS NOT NULL)::int + (l.address IS NOT NULL)::int DESC,
        l.confidence DESC NULLS LAST, l.id
      LIMIT ${DIRECTORY_PAGE_SIZE} OFFSET ${(page - 1) * DIRECTORY_PAGE_SIZE}`;
    const full = await this.prisma.directoryListing.findMany({
      where: { id: { in: rows.map((r) => r.id) } },
      include: { category: true },
    });
    const byId = new Map(full.map((r) => [r.id, r]));
    const total = rows[0]?.total ?? 0;
    return {
      items: rows.map((r) =>
        item(byId.get(r.id)!, r.distance === null ? null : Math.round(r.distance * 10) / 10),
      ),
      total,
      page,
      pages: Math.ceil(total / DIRECTORY_PAGE_SIZE),
    };
  }
}
