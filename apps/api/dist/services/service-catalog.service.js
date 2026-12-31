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
exports.ServiceCatalogService = exports.taking = exports.average = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const audit_service_1 = require("../audit/audit.service");
const city_module_1 = require("../common/city-module");
const prisma_service_1 = require("../prisma/prisma.service");
/** Setting key and fallback for each field (keys are shared with the seed). */
const FIELDS = {
    commissionPercent: ['services.commission_percent', 10],
    openHour: ['services.open_hour', 8],
    closeHour: ['services.close_hour', 20],
    noticeHours: ['services.notice_hours', 2],
};
const names = Object.keys(FIELDS);
const serviceView = (s) => ({
    id: s.id,
    nameEn: s.nameEn,
    nameHi: s.nameHi,
    detailsEn: s.detailsEn,
    detailsHi: s.detailsHi,
    pricePaise: s.pricePaise,
    minutes: s.minutes,
});
/** Rating to one decimal; null = not rated yet. */
const average = (sum, count) => count ? Math.round((sum / count) * 10) / 10 : null;
exports.average = average;
/** Workers customers can get right now. */
const taking = (cityId) => ({
    status: 'approved',
    isOnline: true,
    ...(cityId ? { cityId } : {}),
});
exports.taking = taking;
/** What can be booked, at which price, and the staff screens to change it. */
let ServiceCatalogService = class ServiceCatalogService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    city(slug, db = this.prisma) {
        return (0, city_module_1.cityWithModule)(db, slug, 'home_services');
    }
    card(c) {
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
    async categories(citySlug) {
        const city = await this.city(citySlug);
        if (!city)
            return [];
        const rows = await this.prisma.serviceCategory.findMany({
            where: { isActive: true },
            orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
            include: {
                services: { where: { isActive: true } },
                _count: { select: { providers: { where: { provider: (0, exports.taking)(city.id) } } } },
            },
        });
        return rows.map((c) => this.card(c));
    }
    async category(slug, citySlug) {
        const city = await this.city(citySlug);
        const c = city &&
            (await this.prisma.serviceCategory.findFirst({
                where: { slug, isActive: true },
                include: {
                    services: {
                        where: { isActive: true },
                        orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
                    },
                    _count: { select: { providers: { where: { provider: (0, exports.taking)(city.id) } } } },
                },
            }));
        if (!c)
            throw new common_1.NotFoundException('Service not found');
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
                rating: r.rating,
                comment: r.comment,
                author: r.customer.name?.split(' ')[0] ?? '', // first name only
                createdAt: r.ratedAt.toISOString(),
            })),
        };
    }
    // ─── Settings ───
    async settings() {
        const rows = await this.prisma.appSetting.findMany({
            where: { key: { in: names.map((n) => FIELDS[n][0]) } },
        });
        const saved = new Map(rows.map((r) => [r.key, r.value]));
        return Object.fromEntries(names.map((n) => {
            const [key, fallback] = FIELDS[n];
            const v = saved.get(key);
            return [n, typeof v === 'number' ? v : fallback];
        }));
    }
    async saveSettings(actorId, value) {
        const before = await this.settings();
        await this.prisma.$transaction(async (tx) => {
            for (const n of names) {
                const key = FIELDS[n][0];
                const data = { value: value[n], updatedBy: actorId };
                await tx.appSetting.upsert({ where: { key }, update: data, create: { key, ...data } });
            }
            await this.audit.record({
                action: 'settings.services.update',
                entityType: 'setting',
                entityId: 'services',
                before,
                after: value,
            }, tx);
        });
        return this.settings();
    }
    // ─── Staff ───
    async adminList() {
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
    async saveCategory(b, id) {
        const old = id ? await this.prisma.serviceCategory.findUnique({ where: { id } }) : null;
        if (id && !old)
            throw new common_1.NotFoundException('Category not found');
        await this.prisma.$transaction(async (tx) => {
            const base = (0, shared_1.slugify)(b.nameEn, 50) || 'service';
            const taken = !old && (await tx.serviceCategory.findUnique({ where: { slug: base } }));
            const slug = taken ? `${base}-${(0, node_crypto_1.randomBytes)(2).toString('hex')}` : base;
            // The slug is part of public links, so renaming never changes it.
            const c = old
                ? await tx.serviceCategory.update({ where: { id: old.id }, data: b })
                : await tx.serviceCategory.create({ data: { ...b, slug } });
            await this.audit.record({
                action: old ? 'service_category.update' : 'service_category.create',
                entityType: 'service_category',
                entityId: c.id,
                before: old ?? undefined,
                after: b,
            }, tx);
        });
        return this.adminList();
    }
    async saveService(b, id) {
        const [old, category] = await Promise.all([
            id ? this.prisma.service.findUnique({ where: { id } }) : null,
            this.prisma.serviceCategory.findUnique({ where: { id: b.categoryId } }),
        ]);
        if (id && !old)
            throw new common_1.NotFoundException('Service not found');
        if (!category)
            throw new common_1.BadRequestException('Choose a category');
        const data = { ...b, detailsEn: b.detailsEn ?? null, detailsHi: b.detailsHi ?? null };
        await this.prisma.$transaction(async (tx) => {
            const s = old
                ? await tx.service.update({ where: { id: old.id }, data })
                : await tx.service.create({
                    data: {
                        ...data,
                        slug: `${(0, shared_1.slugify)(b.nameEn, 70) || 'service'}-${(0, node_crypto_1.randomBytes)(3).toString('hex')}`,
                    },
                });
            await this.audit.record({
                action: old ? 'service.update' : 'service.create',
                entityType: 'service',
                entityId: s.id,
                before: old ?? undefined,
                after: data,
            }, tx);
        });
        return this.adminList();
    }
};
exports.ServiceCatalogService = ServiceCatalogService;
exports.ServiceCatalogService = ServiceCatalogService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], ServiceCatalogService);
//# sourceMappingURL=service-catalog.service.js.map