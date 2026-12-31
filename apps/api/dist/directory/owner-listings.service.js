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
exports.OwnerListingsService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const directory_service_1 = require("./directory.service");
const search_text_1 = require("./search-text");
const PAGE = 20;
const include = {
    category: true,
    city: true,
    submittedBy: { select: { name: true, phone: true } },
};
const view = (r) => ({
    ...(0, directory_service_1.item)(r),
    city: { slug: r.city.slug, nameEn: r.city.nameEn, nameHi: r.city.nameHi },
    status: r.status,
    statusReason: r.statusReason,
    createdAt: r.createdAt.toISOString(),
});
/** Free listings from shop owners, and the staff who approve them. */
let OwnerListingsService = class OwnerListingsService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async mine(userId) {
        const rows = await this.prisma.directoryListing.findMany({
            where: { submittedById: userId },
            include,
            orderBy: { createdAt: 'desc' },
        });
        return rows.map(view);
    }
    async options() {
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
                    .map((a) => ({ nameEn: a.areaEn, nameHi: a.areaHi ?? a.areaEn })),
            })),
            categories: categories.map(directory_service_1.categoryInfo),
        };
    }
    /** New listing, or a correction. Either way staff check it before it is public. */
    async save(userId, b, id) {
        const [city, category, old] = await Promise.all([
            this.prisma.city.findFirst({ where: { slug: b.city, isActive: true } }),
            this.prisma.directoryCategory.findUnique({ where: { slug: b.category } }),
            id ? this.prisma.directoryListing.findFirst({ where: { id, submittedById: userId } }) : null,
        ]);
        if (id && !old)
            throw new common_1.NotFoundException('Listing not found');
        if (old?.status === 'hidden')
            throw new common_1.ForbiddenException('This listing was removed. Please contact support.');
        if (!city)
            throw new common_1.BadRequestException('We are not in this city yet');
        if (!category)
            throw new common_1.BadRequestException('Choose a type from the list');
        if (!old) {
            const count = await this.prisma.directoryListing.count({ where: { submittedById: userId } });
            if (count >= shared_1.MAX_OWN_LISTINGS)
                throw new common_1.BadRequestException(`You can add up to ${shared_1.MAX_OWN_LISTINGS} listings`);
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
            status: 'pending',
            statusReason: null,
            reviewedAt: null,
            searchText: (0, search_text_1.searchText)(b.name, area?.areaEn, area?.areaHi, b.address, b.pincode, category.nameEn, category.nameHi, category.keywords),
        };
        const row = await this.prisma.$transaction(async (tx) => {
            const saved = old
                ? await tx.directoryListing.update({ where: { id: old.id }, data, include })
                : await tx.directoryListing.create({
                    data: {
                        ...data,
                        submittedById: userId,
                        source: 'owner',
                        sourceId: (0, node_crypto_1.randomUUID)(),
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
    async remove(userId, id) {
        await this.prisma.$transaction(async (tx) => {
            const { count } = await tx.directoryListing.deleteMany({
                where: { id, submittedById: userId },
            });
            if (!count)
                throw new common_1.NotFoundException('Listing not found');
            await this.record(tx, 'directory.delete', id);
        });
    }
    async adminList(q) {
        const digits = q.q?.replace(/\D/g, '') ?? '';
        const where = {
            status: q.status,
            ...(q.city ? { city: { slug: q.city } } : {}),
            ...(q.q
                ? {
                    OR: [
                        { AND: (0, search_text_1.searchTokens)(q.q).map((t) => ({ searchText: { contains: ` ${t}` } })) },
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
        const items = await Promise.all(rows.map(async (r) => ({
            ...view(r),
            source: r.source,
            updatedAt: r.updatedAt.toISOString(),
            submittedBy: r.submittedBy,
            similar: r.status === 'pending' ? await this.similar(r) : [],
        })));
        return { items, total, page: q.page, pageSize: PAGE };
    }
    async decide(id, d) {
        const old = await this.prisma.directoryListing.findUnique({ where: { id } });
        if (!old)
            throw new common_1.NotFoundException('Listing not found');
        if (d.status === 'rejected' && old.status !== 'pending')
            throw new common_1.BadRequestException('Only a waiting listing can be rejected');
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
            if (!count)
                throw new common_1.ConflictException('This listing just changed. Please check it again.');
            await this.record(tx, `directory.${d.status}`, id, { status: old.status }, data);
        });
        return { status: d.status };
    }
    similar(r) {
        return this.prisma.$queryRaw `
      SELECT id, name, address, phone, updated_at AS "updatedAt" FROM directory_listings
      WHERE city_id = ${r.cityId}::uuid AND status = 'published' AND id <> ${r.id}::uuid
        AND (phone = ${r.phone} OR similarity(lower(name), lower(${r.name})) > 0.45)
      ORDER BY (phone IS NOT DISTINCT FROM ${r.phone}) DESC,
        similarity(lower(name), lower(${r.name})) DESC
      LIMIT 3`;
    }
    record(tx, action, entityId, before, after) {
        return this.audit.record({ action, entityType: 'directory_listing', entityId, before: before ?? undefined, after }, tx);
    }
};
exports.OwnerListingsService = OwnerListingsService;
exports.OwnerListingsService = OwnerListingsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], OwnerListingsService);
//# sourceMappingURL=owner-listings.service.js.map