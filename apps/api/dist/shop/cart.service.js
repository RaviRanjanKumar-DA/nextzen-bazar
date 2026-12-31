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
exports.CartService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const prisma_service_1 = require("../prisma/prisma.service");
const catalog_service_1 = require("./catalog.service");
const refunds_service_1 = require("../payments/refunds.service");
const coupons_service_1 = require("./coupons.service");
const shop_settings_service_1 = require("./shop-settings.service");
let CartService = class CartService {
    prisma;
    catalog;
    settings;
    coupons;
    refunds;
    constructor(prisma, catalog, settings, coupons, refunds) {
        this.prisma = prisma;
        this.catalog = catalog;
        this.settings = settings;
        this.coupons = coupons;
        this.refunds = refunds;
    }
    async get(userId) {
        const items = await this.prisma.cartItem.findMany({
            where: { userId },
            orderBy: { updatedAt: 'asc' },
            select: { variantId: true, qty: true },
        });
        return { items };
    }
    /** Replaces the cart; variants that no longer exist are dropped quietly. */
    async replace(userId, items) {
        const known = await this.prisma.productVariant.findMany({
            where: { id: { in: items.map((i) => i.variantId) } },
            select: { id: true },
        });
        const ids = new Set(known.map((v) => v.id));
        const keep = items.filter((i) => ids.has(i.variantId));
        await this.prisma.$transaction(async (tx) => {
            await tx.cartItem.deleteMany({
                where: { userId, variantId: { notIn: keep.map((i) => i.variantId) } },
            });
            for (const { variantId, qty } of keep)
                await tx.cartItem.upsert({
                    where: { userId_variantId: { userId, variantId } },
                    update: { qty },
                    create: { userId, variantId, qty },
                });
        });
        return this.get(userId);
    }
    /** On login: the browser's guest cart joins the saved one; the larger quantity wins. */
    async merge(userId, guest) {
        const lines = new Map((await this.get(userId)).items.map((i) => [i.variantId, i.qty]));
        for (const g of guest)
            lines.set(g.variantId, Math.min(shared_1.MAX_QTY, Math.max(g.qty, lines.get(g.variantId) ?? 0)));
        const items = [...lines].map(([variantId, qty]) => ({ variantId, qty }));
        return this.replace(userId, items.slice(-shared_1.MAX_CART_LINES));
    }
    async quote(items, citySlug, coupon) {
        return (await this.price(items, citySlug, this.prisma, coupon)).quote;
    }
    /** The one place cart prices are worked out: used by the cart page and again at checkout. */
    async price(items, citySlug, db = this.prisma, ask) {
        const [settings, city, rows] = await Promise.all([
            this.settings.get(),
            this.catalog.cityWithShop(citySlug),
            db.productVariant.findMany({
                where: { id: { in: items.map((i) => i.variantId) } },
                include: {
                    product: {
                        include: {
                            vendor: true,
                            category: { select: { icon: true, isActive: true } },
                            images: { orderBy: { sortOrder: 'asc' }, take: 1 },
                        },
                    },
                },
            }),
        ]);
        const byId = new Map(rows.map((r) => [r.id, r]));
        const vendorIds = new Map();
        const shops = new Map();
        let mrpPaise = 0;
        for (const { variantId, qty } of items) {
            const v = byId.get(variantId);
            if (!v)
                continue;
            const { product: p } = v;
            const available = Math.min(v.stock, shared_1.MAX_QTY);
            let problem = null;
            if (!v.isActive ||
                p.status !== 'active' ||
                !p.category.isActive ||
                p.vendor.status !== 'approved')
                problem = 'unavailable';
            else if (!city || p.vendor.cityId !== city.id)
                problem = 'other_city';
            else if (!p.vendor.isOpen)
                problem = 'shop_closed';
            else if (!available)
                problem = 'out_of_stock';
            else if (qty > available)
                problem = 'low_stock';
            const line = {
                variantId,
                qty,
                available,
                name: p.name,
                nameHi: p.nameHi,
                variantLabel: v.label,
                productSlug: p.slug,
                imageId: p.images[0]?.fileId ?? null,
                icon: p.category.icon,
                pricePaise: v.pricePaise,
                mrpPaise: v.mrpPaise,
                problem,
            };
            const shop = shops.get(p.vendor.slug) ?? {
                shopSlug: p.vendor.slug,
                shopName: p.vendor.shopName,
                lines: [],
                subtotalPaise: 0,
                deliveryPaise: 0,
                discountPaise: 0,
                toFreeDeliveryPaise: 0,
            };
            shop.lines.push(line);
            if (!problem) {
                shop.subtotalPaise += v.pricePaise * qty;
                mrpPaise += v.mrpPaise * qty;
            }
            shops.set(p.vendor.slug, shop);
            vendorIds.set(p.vendor.slug, p.vendorId);
        }
        const list = [...shops.values()];
        const { deliveryPaise: fee, freeDeliveryAbovePaise: freeAbove } = settings;
        for (const s of list) {
            if (!s.subtotalPaise || !fee || (freeAbove && s.subtotalPaise >= freeAbove))
                continue;
            s.deliveryPaise = fee;
            s.toFreeDeliveryPaise = freeAbove ? freeAbove - s.subtotalPaise : 0;
        }
        const sum = (f) => list.reduce((n, s) => n + f(s), 0);
        const subtotalPaise = sum((s) => s.subtotalPaise);
        const deliveryPaise = sum((s) => s.deliveryPaise);
        const coupon = ask ? await this.coupons.apply(ask, subtotalPaise, db) : null;
        const discountPaise = coupon?.discountPaise ?? 0;
        const shares = (0, shared_1.splitAmount)(discountPaise, list.map((s) => s.subtotalPaise));
        list.forEach((s, i) => (s.discountPaise = shares[i]));
        const totalPaise = subtotalPaise + deliveryPaise - discountPaise;
        const missing = items.filter((i) => !byId.has(i.variantId)).map((i) => i.variantId);
        return {
            vendorIds,
            couponId: coupon?.id ?? null,
            ownerIds: new Set(rows.map((r) => r.product.vendor.userId)),
            quote: {
                shops: list,
                missing,
                mrpPaise,
                subtotalPaise,
                deliveryPaise,
                discountPaise,
                coupon: coupon?.applied ?? null,
                totalPaise,
                canOrder: totalPaise > 0 && !missing.length && list.every((s) => s.lines.every((l) => !l.problem)),
                cod: {
                    allowed: settings.codEnabled && totalPaise <= settings.codMaxPaise,
                    maxPaise: settings.codMaxPaise,
                },
                online: {
                    allowed: settings.onlineEnabled &&
                        this.refunds.setup().mode !== 'off' &&
                        totalPaise <= shared_1.MAX_ONLINE_PAISE,
                },
            },
        };
    }
};
exports.CartService = CartService;
exports.CartService = CartService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        catalog_service_1.CatalogService,
        shop_settings_service_1.ShopSettingsService,
        coupons_service_1.CouponsService,
        refunds_service_1.RefundsService])
], CartService);
//# sourceMappingURL=cart.service.js.map