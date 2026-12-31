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
exports.ProvidersService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const access_service_1 = require("../access/access.service");
const alerts_service_1 = require("../alerts/alerts.service");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const files_module_1 = require("../files/files.module");
const bookings_service_1 = require("./bookings.service");
const service_catalog_service_1 = require("./service-catalog.service");
const include = {
    city: true,
    skills: { include: { category: true }, orderBy: { category: { sortOrder: 'asc' } } },
};
const view = (p) => ({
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
    rating: (0, service_catalog_service_1.average)(p.ratingSum, p.ratingCount),
    ratingCount: p.ratingCount,
    jobsDone: p.jobsDone,
    createdAt: p.createdAt.toISOString(),
    photoId: p.photoFileId,
    photoChecked: !!p.photoCheckedAt,
});
/** Workers: applying, the ID check and approval by staff, and their own numbers. */
let ProvidersService = class ProvidersService {
    prisma;
    access;
    audit;
    alerts;
    catalog;
    bookings;
    files;
    constructor(prisma, access, audit, alerts, catalog, bookings, files) {
        this.prisma = prisma;
        this.access = access;
        this.audit = audit;
        this.alerts = alerts;
        this.catalog = catalog;
        this.bookings = bookings;
        this.files = files;
    }
    async mine(userId) {
        const p = await this.prisma.serviceProvider.findUnique({ where: { userId }, include });
        return { provider: p && view(p) };
    }
    /** The caller, as an approved worker. A suspended one can no longer see or change any job. */
    async require(userId) {
        const p = await this.prisma.serviceProvider.findUnique({ where: { userId } });
        if (!p)
            throw new common_1.NotFoundException('You have not joined as a worker yet');
        if (p.status !== 'approved')
            throw new common_1.ForbiddenException('Your work account is not active. Please contact support.');
        return p;
    }
    /** First application, a corrected one after rejection, or an edit by an approved worker. */
    async apply(userId, b) {
        const { city: slug, categoryIds, ...rest } = b;
        const city = await this.catalog.city(slug);
        if (!city)
            throw new common_1.BadRequestException('We are not in this city yet');
        const ids = [...new Set(categoryIds)];
        const old = await this.prisma.serviceProvider.findUnique({ where: { userId }, include });
        if (old?.status === 'suspended')
            throw new common_1.ForbiddenException('Your work account is suspended. Please contact support.');
        if (old?.status === 'approved') {
            // Staff checked the ID for this name, city and kind of work.
            const had = new Set(old.skills.map((s) => s.categoryId));
            if (old.name !== b.name || old.cityId !== city.id || ids.some((i) => !had.has(i)))
                throw new common_1.BadRequestException('Please call support to change your name, city or work');
        }
        await this.checkCategories(ids);
        const data = {
            ...rest,
            about: b.about ?? null,
            cityId: city.id,
            ...(old?.status === 'rejected' ? { status: 'pending', statusReason: null } : {}),
        };
        await this.prisma.$transaction(async (tx) => {
            const p = old
                ? await tx.serviceProvider.update({ where: { id: old.id }, data })
                : await tx.serviceProvider.create({ data: { ...data, userId } });
            await this.setSkills(tx, p.id, ids);
            await this.audit.record({
                action: old ? 'provider.update' : 'provider.apply',
                entityType: 'provider',
                entityId: p.id,
                before: old ? view(old) : undefined,
                after: b,
            }, tx);
            if (!old || old.status === 'rejected')
                await this.alerts.add(tx, 'staff_worker', await this.alerts.staff(tx, 'kyc.approve'), {
                    path: '/admin/providers',
                    vars: { name: b.name },
                    by: userId,
                });
        });
        return this.mine(userId);
    }
    async checkCategories(ids) {
        const found = await this.prisma.serviceCategory.count({
            where: { id: { in: ids }, isActive: true },
        });
        if (found !== ids.length)
            throw new common_1.BadRequestException('Choose the kind of work again');
    }
    async setSkills(tx, providerId, ids) {
        await tx.providerSkill.deleteMany({ where: { providerId } });
        await tx.providerSkill.createMany({
            data: ids.map((categoryId) => ({ providerId, categoryId })),
        });
    }
    /** A new face photo. Customers see it only after staff compared it with the ID. */
    async setPhoto(userId, data) {
        const p = await this.prisma.serviceProvider.findUnique({ where: { userId } });
        if (!p)
            throw new common_1.NotFoundException('Send your application first');
        if (p.status === 'suspended')
            throw new common_1.ForbiddenException('Your work account is suspended. Please contact support.');
        const file = await this.files.saveImage(userId, data, files_module_1.WORKER_PHOTO);
        await this.prisma.$transaction(async (tx) => {
            await this.changePhoto(tx, p, file.id);
            await this.audit.record({ action: 'provider.photo', entityType: 'provider', entityId: p.id, after: file }, tx);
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
    async decidePhoto(id, d) {
        await this.prisma.$transaction(async (tx) => {
            const p = await tx.serviceProvider.findUnique({ where: { id } });
            if (!p)
                throw new common_1.NotFoundException('Worker not found');
            if (p.photoFileId !== d.photoId)
                throw new common_1.BadRequestException('The worker sent another photo. Please look again.');
            if (d.ok)
                await tx.serviceProvider.update({ where: { id }, data: { photoCheckedAt: new Date() } });
            else {
                await this.changePhoto(tx, p, null);
                await this.alerts.add(tx, 'work_photo', p.userId, { path: '/provider/settings' });
            }
            await this.audit.record({ action: 'provider.photo.check', entityType: 'provider', entityId: id, after: d }, tx);
        });
        return view(await this.prisma.serviceProvider.findUniqueOrThrow({ where: { id }, include }));
    }
    async changePhoto(tx, p, to) {
        await tx.serviceProvider.update({
            where: { id: p.id },
            data: { photoFileId: to, photoCheckedAt: null },
        });
        if (p.photoFileId)
            await tx.file.update({ where: { id: p.photoFileId }, data: { deletedAt: new Date() } });
    }
    async setOnline(userId, isOnline) {
        const { id } = await this.require(userId);
        await this.prisma.serviceProvider.update({ where: { id }, data: { isOnline } });
        return this.mine(userId);
    }
    async stats(p) {
        const today = (0, shared_1.istStartOfDay)();
        const month = new Date(today.getTime() - 29 * 86_400_000);
        const sum = (gte) => this.prisma.booking.aggregate({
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
        const net = (a) => (a._sum.totalPaise ?? 0) - (a._sum.commissionPaise ?? 0);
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
    async adminList(q) {
        const text = q.q ? { contains: q.q, mode: 'insensitive' } : undefined;
        const where = {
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
    async decide(actorId, id, d) {
        const p = await this.prisma.serviceProvider.findUnique({ where: { id } });
        if (!p)
            throw new common_1.NotFoundException('Worker not found');
        if (p.userId === actorId && !(await this.access.get(actorId))?.roles.includes('super_admin'))
            throw new common_1.ForbiddenException('You cannot approve yourself');
        if (d.status === 'suspended' && p.status !== 'approved')
            throw new common_1.BadRequestException('Only an active worker can be suspended');
        if (d.status === 'rejected' && p.status !== 'pending')
            throw new common_1.BadRequestException('Only a new application can be rejected');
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
            if (d.status === 'suspended')
                await this.bookings.releaseAll(tx, id, actorId);
            await this.audit.record({
                action: `provider.${d.status}`,
                entityType: 'provider',
                entityId: id,
                before: { status: p.status },
                after: d,
            }, tx);
            await this.alerts.add(tx, `work_${d.status}`, p.userId, { path: '/provider' });
            return row;
        });
        await this.access.invalidate(p.userId);
        return view(saved);
    }
    async adminSkills(id, categoryIds) {
        const old = await this.prisma.serviceProvider.findUnique({ where: { id }, include });
        if (!old)
            throw new common_1.NotFoundException('Worker not found');
        const ids = [...new Set(categoryIds)];
        await this.checkCategories(ids);
        await this.prisma.$transaction(async (tx) => {
            await this.setSkills(tx, id, ids);
            await this.audit.record({
                action: 'provider.skills',
                entityType: 'provider',
                entityId: id,
                before: old.skills.map((s) => s.category.nameEn),
                after: { categoryIds: ids },
            }, tx);
        });
        return view(await this.prisma.serviceProvider.findUniqueOrThrow({ where: { id }, include }));
    }
};
exports.ProvidersService = ProvidersService;
exports.ProvidersService = ProvidersService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        access_service_1.AccessService,
        audit_service_1.AuditService,
        alerts_service_1.AlertsService,
        service_catalog_service_1.ServiceCatalogService,
        bookings_service_1.BookingsService,
        files_module_1.FilesService])
], ProvidersService);
//# sourceMappingURL=providers.service.js.map