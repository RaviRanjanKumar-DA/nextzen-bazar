"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DirectoryService = exports.item = exports.categoryInfo = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const shared_1 = require("@nextzen/shared");
const prisma_service_1 = require("../prisma/prisma.service");
const search_text_1 = require("./search-text");
const categoryInfo = (c) => ({
    slug: c.slug,
    group: c.group,
    module: c.module,
    icon: c.icon,
    nameEn: c.nameEn,
    nameHi: c.nameHi,
});
exports.categoryInfo = categoryInfo;
const item = (r, distanceKm = null) => ({
    id: r.id,
    name: r.name,
    category: (0, exports.categoryInfo)(r.category),
    address: r.address,
    areaEn: r.areaEn,
    areaHi: r.areaHi,
    pincode: r.pincode,
    phone: r.phone,
    lat: r.lat === null ? null : Number(r.lat),
    lng: r.lng === null ? null : Number(r.lng),
    distanceKm,
});
exports.item = item;
/** Public search over real shops, services and places. Only published listings are ever returned. */
let DirectoryService = class DirectoryService {
    prisma;
    strict;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async cities() {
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
    async summary(slug) {
        const city = await this.city(slug);
        const where = { cityId: city.id, status: 'published' };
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
                .map((c) => ({ ...(0, exports.categoryInfo)(c), count: count.get(c.id) })),
            areas: areas
                .map((a) => ({ nameEn: a.areaEn, nameHi: a.areaHi ?? a.areaEn, count: a._count }))
                .sort((a, b) => b.count - a.count),
        };
    }
    async search(slug, query) {
        const city = await this.city(slug);
        const base = [client_1.Prisma.sql `l.city_id = ${city.id}::uuid`, client_1.Prisma.sql `l.status = 'published'`];
        if (query.category)
            base.push(client_1.Prisma.sql `c.slug = ${query.category}`);
        if (query.area)
            base.push(client_1.Prisma.sql `l.area_en = ${query.area}`);
        const tokens = query.q ? (0, search_text_1.searchTokens)(query.q) : [];
        // normalise() leaves only letters, marks and digits, so tokens hold no LIKE wildcards.
        const exact = tokens.map((t) => client_1.Prisma.sql `l.search_text LIKE ${`% ${t}%`}`);
        const found = await this.run([...base, ...exact], query, tokens);
        if (found.total || !tokens.length)
            return { ...found, fuzzy: false };
        // Nothing matched: try close spellings ("farmacy", "jwellers").
        const alike = (await this.hasStrict()) ? 'strict_word_similarity' : 'word_similarity';
        const close = tokens.map((t) => client_1.Prisma.sql `${client_1.Prisma.raw(alike)}(${t}, l.search_text) >= ${alike[0] === 's' ? 0.4 : 0.5}::real`);
        const similar = await this.run([...base, ...close], query, tokens);
        return { ...similar, fuzzy: similar.total > 0 };
    }
    async detail(slug, id) {
        const r = await this.prisma.directoryListing.findFirst({
            where: { id, status: 'published', city: { slug, isActive: true } },
            include: { category: true, city: true },
        });
        if (!r)
            throw new common_1.NotFoundException('Listing not found');
        return {
            ...(0, exports.item)(r),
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
    hasStrict() {
        this.strict ??= this.prisma.$queryRaw `
      SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'strict_word_similarity') AS ok`.then((r) => r[0].ok, (e) => {
            this.strict = undefined;
            throw e;
        });
        return this.strict;
    }
    async city(slug) {
        const city = await this.prisma.city.findFirst({ where: { slug, isActive: true } });
        if (!city)
            throw new common_1.NotFoundException('City not found');
        return city;
    }
    async run(where, { near, page }, tokens) {
        const distance = near
            ? client_1.Prisma.sql `111.2 * sqrt(power(l.lat::float8 - ${near.lat}::float8, 2)
          + power((l.lng::float8 - ${near.lng}::float8) * cos(radians(${near.lat}::float8)), 2))`
            : client_1.Prisma.sql `NULL::float8`;
        // Best first: words in the name, then in the category, then only in the address.
        const relevance = tokens.length
            ? client_1.Prisma.sql `(${client_1.Prisma.join(tokens.map((t) => client_1.Prisma.sql `CASE
              WHEN ' ' || lower(l.name) || ' ' LIKE ${`% ${t} %`} THEN 4
              WHEN ' ' || lower(l.name) LIKE ${`% ${t}%`} THEN 3
              WHEN ' ' || lower(c.name_en || ' ' || c.name_hi || ' ' || c.keywords) LIKE ${`% ${t}%`} THEN 2
              ELSE 0 END`), ' + ')})`
            : client_1.Prisma.sql `0`;
        const order = near ? client_1.Prisma.sql `distance ASC NULLS LAST` : client_1.Prisma.sql `relevance DESC`;
        const rows = await this.prisma.$queryRaw `
      SELECT l.id, ${distance} AS distance, ${relevance} AS relevance, (count(*) OVER ())::int AS total
      FROM directory_listings l JOIN directory_categories c ON c.id = l.category_id
      WHERE ${client_1.Prisma.join(where, ' AND ')}
      ORDER BY ${order}, (l.phone IS NOT NULL)::int + (l.address IS NOT NULL)::int DESC,
        l.confidence DESC NULLS LAST, l.id
      LIMIT ${shared_1.DIRECTORY_PAGE_SIZE} OFFSET ${(page - 1) * shared_1.DIRECTORY_PAGE_SIZE}`;
        const full = await this.prisma.directoryListing.findMany({
            where: { id: { in: rows.map((r) => r.id) } },
            include: { category: true },
        });
        const byId = new Map(full.map((r) => [r.id, r]));
        const total = rows[0]?.total ?? 0;
        return {
            items: rows.map((r) => (0, exports.item)(byId.get(r.id), r.distance === null ? null : Math.round(r.distance * 10) / 10)),
            total,
            page,
            pages: Math.ceil(total / shared_1.DIRECTORY_PAGE_SIZE),
        };
    }
};
exports.DirectoryService = DirectoryService;
exports.DirectoryService = DirectoryService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], DirectoryService);
//# sourceMappingURL=directory.service.js.map