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
exports.VendorsService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const access_service_1 = require("../access/access.service");
const alerts_service_1 = require("../alerts/alerts.service");
const audit_service_1 = require("../audit/audit.service");
const files_module_1 = require("../files/files.module");
const prisma_service_1 = require("../prisma/prisma.service");
const LOW_STOCK = 5;
const productInclude = {
    category: { select: { icon: true } },
    vendor: { select: { shopName: true } },
    images: { orderBy: { sortOrder: 'asc' } },
    variants: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
};
const vendorView = (v) => ({
    id: v.id,
    slug: v.slug,
    shopName: v.shopName,
    description: v.description,
    ownerName: v.ownerName,
    phone: v.phone,
    city: v.city.slug,
    cityNameEn: v.city.nameEn,
    cityNameHi: v.city.nameHi,
    addressLine: v.addressLine,
    pincode: v.pincode,
    gstin: v.gstin,
    fssai: v.fssai,
    status: v.status,
    statusReason: v.statusReason,
    isOpen: v.isOpen,
    createdAt: v.createdAt.toISOString(),
});
const productView = (p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    nameHi: p.nameHi,
    brand: p.brand,
    description: p.description,
    categoryId: p.categoryId,
    icon: p.category.icon,
    status: p.status,
    imageIds: p.images.map((i) => i.fileId),
    variants: p.variants.map((v) => ({
        id: v.id,
        label: v.label,
        mrpPaise: v.mrpPaise,
        pricePaise: v.pricePaise,
        stock: v.stock,
    })),
    soldCount: p.soldCount,
    shopName: p.vendor.shopName,
});
/** Shops: applying, approval by staff, and each shop's own products and numbers. */
let VendorsService = class VendorsService {
    prisma;
    access;
    audit;
    alerts;
    constructor(prisma, access, audit, alerts) {
        this.prisma = prisma;
        this.access = access;
        this.audit = audit;
        this.alerts = alerts;
    }
    // ─── The shop itself ───
    async mine(userId) {
        const v = await this.prisma.vendor.findUnique({ where: { userId }, include: { city: true } });
        return { vendor: v && vendorView(v) };
    }
    /** The caller's shop. Changes to products need an approved one; open orders do not. */
    async require(userId, approved = false) {
        const v = await this.prisma.vendor.findUnique({ where: { userId } });
        if (!v)
            throw new common_1.NotFoundException('You do not have a shop yet');
        if (approved && v.status !== 'approved')
            throw new common_1.ForbiddenException('Your shop is not active. Please contact support.');
        return v;
    }
    /** First application, a corrected one after rejection, or an edit of a live shop. */
    async apply(userId, b) {
        const city = await this.prisma.city.findFirst({ where: { slug: b.city, isActive: true } });
        if (!city)
            throw new common_1.BadRequestException('We are not in this city yet');
        const old = await this.prisma.vendor.findUnique({ where: { userId } });
        if (old?.status === 'suspended')
            throw new common_1.ForbiddenException('Your shop is suspended. Please contact support.');
        if (old?.status === 'approved' && old.cityId !== city.id)
            throw new common_1.BadRequestException('Please call support to move your shop to another city');
        const { city: _c, ...rest } = b;
        const data = {
            ...rest,
            description: b.description ?? null,
            gstin: b.gstin ?? null,
            fssai: b.fssai ?? null,
            cityId: city.id,
            ...(old?.status === 'rejected' ? { status: 'pending', statusReason: null } : {}),
        };
        const v = await this.prisma.$transaction(async (tx) => {
            const saved = old
                ? await tx.vendor.update({ where: { id: old.id }, data, include: { city: true } })
                : await tx.vendor.create({
                    data: { ...data, userId, slug: await this.freeSlug(tx, b.shopName) },
                    include: { city: true },
                });
            if (old && old.shopName !== b.shopName)
                await this.reindex(tx, { vendorId: old.id });
            await this.audit.record({
                action: old ? 'vendor.update' : 'vendor.apply',
                entityType: 'vendor',
                entityId: saved.id,
                before: old ?? undefined,
                after: data,
            }, tx);
            if (!old || old.status === 'rejected')
                await this.alerts.add(tx, 'staff_shop', await this.alerts.staff(tx, 'kyc.approve'), {
                    path: '/admin/vendors',
                    vars: { name: b.shopName },
                    by: userId,
                });
            return saved;
        });
        return { vendor: vendorView(v) };
    }
    async setOpen(userId, isOpen) {
        const { id } = await this.require(userId, true);
        const v = await this.prisma.vendor.update({
            where: { id },
            data: { isOpen },
            include: { city: true },
        });
        return { vendor: vendorView(v) };
    }
    async freeSlug(tx, name) {
        const base = (0, shared_1.slugify)(name, 70) || 'shop';
        const taken = await tx.vendor.findUnique({ where: { slug: base } });
        return taken || base === 'shop' ? `${base}-${(0, node_crypto_1.randomBytes)(3).toString('hex')}` : base;
    }
    async stats(vendorId) {
        const today = (0, shared_1.istStartOfDay)();
        const month = new Date(today.getTime() - 29 * 86_400_000);
        const delivered = { vendorId, status: 'delivered' };
        const [toAccept, inProgress, day, days30, products, low] = await Promise.all([
            this.prisma.order.count({ where: { vendorId, status: 'placed' } }),
            this.prisma.order.count({
                where: { vendorId, status: { in: ['accepted', 'packed', 'out_for_delivery'] } },
            }),
            this.prisma.order.aggregate({
                where: { ...delivered, deliveredAt: { gte: today } },
                _count: true,
                _sum: { totalPaise: true, refundedPaise: true },
            }),
            this.prisma.order.aggregate({
                where: { ...delivered, deliveredAt: { gte: month } },
                _sum: { totalPaise: true, refundedPaise: true, commissionPaise: true },
            }),
            this.prisma.product.count({ where: { vendorId, status: 'active' } }),
            this.prisma.productVariant.findMany({
                where: {
                    isActive: true,
                    stock: { lte: LOW_STOCK },
                    product: { vendorId, status: 'active' },
                },
                orderBy: { stock: 'asc' },
                take: 10,
                include: { product: { select: { id: true, name: true } } },
            }),
        ]);
        const net = (s) => (s.totalPaise ?? 0) - (s.refundedPaise ?? 0);
        return {
            toAccept,
            inProgress,
            deliveredToday: day._count,
            salesTodayPaise: net(day._sum),
            sales30dPaise: net(days30._sum),
            commission30dPaise: days30._sum.commissionPaise ?? 0,
            products,
            lowStock: low.map((v) => ({
                id: v.product.id,
                name: v.product.name,
                label: v.label,
                stock: v.stock,
            })),
        };
    }
    // ─── Products ───
    async products(where, q) {
        const full = {
            ...where,
            ...(q.q ? { searchText: { contains: q.q.toLowerCase() } } : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.product.count({ where: full }),
            this.prisma.product.findMany({
                where: full,
                include: productInclude,
                orderBy: { createdAt: 'desc' },
                skip: (q.page - 1) * q.pageSize,
                take: q.pageSize,
            }),
        ]);
        return { items: rows.map(productView), total, page: q.page, pageSize: q.pageSize };
    }
    async product(where) {
        const p = await this.prisma.product.findFirst({ where, include: productInclude });
        if (!p)
            throw new common_1.NotFoundException('Product not found');
        return productView(p);
    }
    async saveProduct(vendor, b, id) {
        const [category, files, old] = await Promise.all([
            this.prisma.category.findFirst({ where: { id: b.categoryId, isActive: true } }),
            this.prisma.file.count({
                where: { id: { in: b.imageIds }, ownerId: vendor.userId, purpose: files_module_1.PRODUCT_IMAGE },
            }),
            id
                ? this.prisma.product.findFirst({
                    where: { id, vendorId: vendor.id },
                    include: { variants: { where: { isActive: true } } },
                })
                : null,
        ]);
        if (id && !old)
            throw new common_1.NotFoundException('Product not found');
        if (!category)
            throw new common_1.BadRequestException('Choose a category');
        if (files !== b.imageIds.length)
            throw new common_1.BadRequestException('A photo is missing. Please upload it again.');
        if (old?.status === 'blocked' && b.status === 'active')
            throw new common_1.ForbiddenException('Our team took this product off sale. Please contact support.');
        const known = new Set(old?.variants.map((v) => v.id));
        if (b.variants.some((v) => v.id && !known.has(v.id)))
            throw new common_1.ConflictException('This product has changed. Please reload the page.');
        const data = {
            name: b.name,
            nameHi: b.nameHi ?? null,
            brand: b.brand ?? null,
            description: b.description ?? null,
            categoryId: b.categoryId,
            status: old?.status === 'blocked' ? old.status : b.status,
            fromPricePaise: Math.min(...b.variants.map((v) => v.pricePaise)),
        };
        const images = b.imageIds.map((fileId, sortOrder) => ({ fileId, sortOrder }));
        const productId = await this.prisma.$transaction(async (tx) => {
            const p = old
                ? await tx.product.update({ where: { id: old.id }, data })
                : await tx.product.create({
                    data: {
                        ...data,
                        vendorId: vendor.id,
                        slug: `${(0, shared_1.slugify)(b.name, 120) || 'item'}-${(0, node_crypto_1.randomBytes)(3).toString('hex')}`,
                    },
                });
            await tx.productImage.deleteMany({ where: { productId: p.id } });
            await tx.productImage.createMany({ data: images.map((i) => ({ ...i, productId: p.id })) });
            const keep = b.variants.flatMap((v) => (v.id ? [v.id] : []));
            await tx.productVariant.updateMany({
                where: { productId: p.id, id: { notIn: keep } },
                data: { isActive: false },
            });
            for (const [sortOrder, { id: variantId, ...v }] of b.variants.entries()) {
                if (variantId)
                    await tx.productVariant.update({ where: { id: variantId }, data: { ...v, sortOrder } });
                else
                    await tx.productVariant.create({ data: { ...v, sortOrder, productId: p.id } });
            }
            await this.reindex(tx, { productId: p.id });
            return p.id;
        });
        return this.product({ id: productId });
    }
    /** Rebuilds the text that search looks at, for one product, one shop or one category. */
    async reindex(tx, f) {
        await tx.$executeRaw `
      UPDATE products p SET search_text = lower(concat_ws(' ', p.name, p.name_hi, p.brand, c.name_en, c.name_hi, v.shop_name))
      FROM categories c, vendors v
      WHERE c.id = p.category_id AND v.id = p.vendor_id
        AND (${f.productId ?? null}::uuid IS NULL OR p.id = ${f.productId ?? null}::uuid)
        AND (${f.vendorId ?? null}::uuid IS NULL OR p.vendor_id = ${f.vendorId ?? null}::uuid)
        AND (${f.categoryId ?? null}::uuid IS NULL OR p.category_id = ${f.categoryId ?? null}::uuid)`;
    }
    // ─── Staff ───
    async adminList(q) {
        const text = q.q ? { contains: q.q, mode: 'insensitive' } : undefined;
        const where = {
            ...(q.status ? { status: q.status } : {}),
            ...(text ? { OR: [{ shopName: text }, { ownerName: text }, { phone: text }] } : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.vendor.count({ where }),
            this.prisma.vendor.findMany({
                where,
                include: { city: true },
                orderBy: { createdAt: 'desc' },
                skip: (q.page - 1) * q.pageSize,
                take: q.pageSize,
            }),
        ]);
        return { items: rows.map(vendorView), total, page: q.page, pageSize: q.pageSize };
    }
    async decide(actorId, id, d) {
        const v = await this.prisma.vendor.findUnique({ where: { id } });
        if (!v)
            throw new common_1.NotFoundException('Shop not found');
        if (v.userId === actorId && !(await this.access.get(actorId))?.roles.includes('super_admin'))
            throw new common_1.ForbiddenException('You cannot approve your own shop');
        if (d.status === 'suspended' && v.status !== 'approved')
            throw new common_1.BadRequestException('Only a live shop can be suspended');
        if (d.status === 'rejected' && v.status !== 'pending')
            throw new common_1.BadRequestException('Only a new application can be rejected');
        const saved = await this.prisma.$transaction(async (tx) => {
            if (d.status === 'approved') {
                const role = await tx.role.findUniqueOrThrow({ where: { key: 'vendor' } });
                await tx.userRole.upsert({
                    where: { userId_roleId: { userId: v.userId, roleId: role.id } },
                    update: {},
                    create: { userId: v.userId, roleId: role.id, grantedBy: actorId },
                });
            }
            const row = await tx.vendor.update({
                where: { id },
                data: {
                    status: d.status,
                    statusReason: d.status === 'approved' ? null : d.reason,
                    ...(d.status === 'approved' && !v.approvedAt ? { approvedAt: new Date() } : {}),
                },
                include: { city: true },
            });
            await this.audit.record({
                action: `vendor.${d.status}`,
                entityType: 'vendor',
                entityId: id,
                before: { status: v.status },
                after: d,
            }, tx);
            await this.alerts.add(tx, `shop_${d.status}`, v.userId, { path: '/vendor' });
            return row;
        });
        await this.access.invalidate(v.userId);
        return vendorView(saved);
    }
    async setBlocked(id, blocked) {
        const p = await this.product({ id });
        if ((p.status === 'blocked') === blocked)
            return p;
        await this.prisma.$transaction(async (tx) => {
            // Unblocked products come back as "hidden": the shop checks and puts them on sale.
            await tx.product.update({
                where: { id },
                data: { status: blocked ? 'blocked' : 'hidden' },
            });
            await this.audit.record({
                action: blocked ? 'product.block' : 'product.unblock',
                entityType: 'product',
                entityId: id,
                before: { status: p.status },
            }, tx);
        });
        return this.product({ id });
    }
    async categories() {
        const rows = await this.prisma.category.findMany({
            orderBy: [{ sortOrder: 'asc' }, { nameEn: 'asc' }],
            include: { _count: { select: { products: true } } },
        });
        return rows.map(({ _count, ...c }) => ({ ...c, productCount: _count.products }));
    }
    async saveCategory(b, id) {
        const old = id ? await this.prisma.category.findUnique({ where: { id } }) : null;
        if (id && !old)
            throw new common_1.NotFoundException('Category not found');
        await this.prisma.$transaction(async (tx) => {
            const base = (0, shared_1.slugify)(b.nameEn, 50) || 'category';
            const taken = !old && (await tx.category.findUnique({ where: { slug: base } }));
            const slug = taken ? `${base}-${(0, node_crypto_1.randomBytes)(2).toString('hex')}` : base;
            // The slug is part of public links, so renaming never changes it.
            const c = old
                ? await tx.category.update({ where: { id: old.id }, data: b })
                : await tx.category.create({ data: { ...b, slug } });
            if (old)
                await this.reindex(tx, { categoryId: c.id });
            await this.audit.record({
                action: old ? 'category.update' : 'category.create',
                entityType: 'category',
                entityId: c.id,
                before: old ?? undefined,
                after: b,
            }, tx);
        });
        return this.categories();
    }
};
exports.VendorsService = VendorsService;
exports.VendorsService = VendorsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        access_service_1.AccessService,
        audit_service_1.AuditService,
        alerts_service_1.AlertsService])
], VendorsService);
//# sourceMappingURL=vendors.service.js.map