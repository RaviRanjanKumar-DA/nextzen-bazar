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
exports.ReturnsService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const shared_1 = require("@nextzen/shared");
const ledger_service_1 = require("../accounts/ledger.service");
const alerts_service_1 = require("../alerts/alerts.service");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const refunds_service_1 = require("../payments/refunds.service");
const orders_service_1 = require("./orders.service");
const return_view_1 = require("./return-view");
const shop_settings_service_1 = require("./shop-settings.service");
const MAX_CODE_MISSES = 5;
const jobInclude = {
    ...return_view_1.returnInclude,
    order: { include: { vendor: { select: { shopName: true, phone: true, userId: true } } } },
};
const changed = () => new common_1.ConflictException('This return has changed. Please refresh.');
/**
 * Returns. The shop collects the items, and the customer then tells a 4-digit code. Cash orders:
 * the shop gives the money back first. Paid online: we send it back and take it from the shop.
 */
let ReturnsService = class ReturnsService {
    prisma;
    orders;
    ledger;
    settings;
    audit;
    refunds;
    alerts;
    constructor(prisma, orders, ledger, settings, audit, refunds, alerts) {
        this.prisma = prisma;
        this.orders = orders;
        this.ledger = ledger;
        this.settings = settings;
        this.audit = audit;
        this.refunds = refunds;
        this.alerts = alerts;
    }
    // ─── Customer ───
    async request(customerId, orderId, b) {
        const o = await this.prisma.order.findFirst({
            where: { id: orderId, customerId },
            include: {
                vendor: { select: { userId: true } },
                items: {
                    include: {
                        variant: {
                            select: { product: { select: { category: { select: { returnable: true } } } } },
                        },
                    },
                },
            },
        });
        if (!o)
            throw new common_1.NotFoundException('Order not found');
        const { returnDays } = await this.settings.get();
        if (o.status !== 'delivered' || !o.deliveredAt)
            throw new common_1.BadRequestException('You can return items after they are delivered');
        if ((0, shared_1.returnUntil)(o.deliveredAt, returnDays) < new Date())
            throw new common_1.BadRequestException('The time to return this order is over. Please call us.');
        let goodsPaise = 0;
        for (const { itemId, qty } of b.items) {
            const i = o.items.find((x) => x.id === itemId);
            if (!i || qty > i.qty - i.returnedQty)
                throw new common_1.BadRequestException('Please choose the items again');
            if (b.reason === 'changed_mind' && !i.variant?.product.category.returnable)
                throw new common_1.BadRequestException(`${i.name} can be returned only if something is wrong`);
            goodsPaise += i.pricePaise * qty;
        }
        // The coupon was shared over all items, so each one is worth a little less than its price.
        const left = o.subtotalPaise - o.returnedPaise - goodsPaise;
        const [, discountPaise] = (0, shared_1.splitAmount)(o.discountPaise, [o.returnedPaise, goodsPaise, left]);
        const delivery = left === 0 && b.reason !== 'changed_mind' ? o.deliveryPaise : 0;
        try {
            await this.prisma.$transaction(async (tx) => {
                await tx.returnRequest.create({
                    data: {
                        orderId,
                        vendorId: o.vendorId,
                        reason: b.reason,
                        note: b.note,
                        goodsPaise,
                        discountPaise,
                        refundPaise: goodsPaise - discountPaise + delivery,
                        code: String((0, node_crypto_1.randomInt)(0, 10_000)).padStart(4, '0'),
                        items: { create: b.items.map((i) => ({ orderItemId: i.itemId, qty: i.qty })) },
                    },
                });
                await this.alerts.add(tx, 'shop_return', o.vendor.userId, {
                    path: '/vendor/returns',
                    vars: { ref: (0, shared_1.orderNumber)(o.number) },
                });
            });
        }
        catch (e) {
            // The database allows one open return per order.
            if (e instanceof client_1.Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
                throw new common_1.ConflictException('There is already a return going on for this order');
            throw e;
        }
        return this.orders.get({ id: orderId }, 'customer');
    }
    async cancel(customerId, orderId, id) {
        const r = await this.find({ id, orderId, order: { customerId } });
        await this.prisma.$transaction((tx) => this.move(tx, r, shared_1.OPEN_RETURN, 'cancelled', null));
        return this.orders.get({ id: orderId }, 'customer');
    }
    // ─── Shop and staff ───
    async list(where, q, as) {
        const full = {
            ...where,
            ...(q.group === 'all'
                ? {}
                : { status: q.group === 'open' ? { in: [...shared_1.OPEN_RETURN] } : { notIn: [...shared_1.OPEN_RETURN] } }),
        };
        const [total, rows] = await Promise.all([
            this.prisma.returnRequest.count({ where: full }),
            this.prisma.returnRequest.findMany({
                where: full,
                include: jobInclude,
                orderBy: { createdAt: q.group === 'open' ? 'asc' : 'desc' },
                skip: (q.page - 1) * q.pageSize,
                take: q.pageSize,
            }),
        ]);
        return { items: rows.map((r) => this.job(r, as)), total, page: q.page, pageSize: q.pageSize };
    }
    async vendorUpdate(vendorId, id, u) {
        const r = await this.find({ id, vendorId });
        if (u.status === 'completed') {
            if (r.status !== 'approved')
                throw changed();
            await this.checkCode(r, u.code);
            await this.prisma.$transaction((tx) => this.complete(tx, r, u.restock, null));
        }
        else {
            const why = u.status === 'rejected' ? u.reason : null;
            await this.prisma.$transaction((tx) => this.move(tx, r, ['requested'], u.status, why));
        }
        this.refunds.kick();
        return this.job(await this.find({ id }), 'vendor');
    }
    async adminUpdate(id, u) {
        const r = await this.find({ id });
        try {
            await this.prisma.$transaction(async (tx) => {
                if (u.status === 'completed') {
                    if (!shared_1.OPEN_RETURN.includes(r.status))
                        throw changed();
                    await this.complete(tx, r, u.restock, u.reason);
                }
                else if (u.status === 'approved') {
                    // Overruling a "no" from the shop: the order must not have changed since.
                    if (r.status === 'rejected')
                        await this.checkStillFits(tx, r);
                    await this.move(tx, r, ['requested', 'rejected'], 'approved', u.reason);
                }
                else
                    await this.move(tx, r, shared_1.OPEN_RETURN, 'rejected', u.reason);
                await this.audit.record({
                    action: `return.${u.status}`,
                    entityType: 'return',
                    entityId: id,
                    before: { status: r.status },
                    after: u,
                }, tx);
            });
        }
        catch (e) {
            if (e instanceof client_1.Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
                throw new common_1.ConflictException('There is already another return going on for this order');
            throw e;
        }
        this.refunds.kick();
        return this.job(await this.find({ id }), 'staff');
    }
    async checkStillFits(tx, r) {
        const later = await tx.returnRequest.count({
            where: { orderId: r.orderId, status: 'completed', closedAt: { gt: r.createdAt } },
        });
        if (later)
            throw new common_1.ConflictException('Other items were returned since. Ask the customer to try again.');
    }
    async find(where) {
        const r = await this.prisma.returnRequest.findFirst({ where, include: jobInclude });
        if (!r)
            throw new common_1.NotFoundException('Return not found');
        return r;
    }
    /** Misses are counted outside the status change, so a wrong guess is never rolled back. */
    async checkCode(r, code) {
        const { count } = await this.prisma.returnRequest.updateMany({
            where: { id: r.id, codeMisses: { lt: MAX_CODE_MISSES } },
            data: { codeMisses: { increment: 1 } },
        });
        if (!count)
            throw new common_1.BadRequestException('Too many wrong codes. Please call support to finish it.');
        if (code !== r.code)
            throw new common_1.BadRequestException('Wrong code. Ask the customer to read it again.');
    }
    async move(tx, r, from, to, reason) {
        if (!from.includes(r.status))
            throw changed();
        // Only from the status we looked at, so two people cannot both act on it.
        const { count } = await tx.returnRequest.updateMany({
            where: { id: r.id, status: r.status },
            data: {
                status: to,
                statusReason: reason,
                closedAt: shared_1.OPEN_RETURN.includes(to) ? null : new Date(),
            },
        });
        if (!count)
            throw changed();
        if (to !== 'requested' && to !== 'cancelled')
            await this.alerts.add(tx, `return_${to}`, r.order.customerId, {
                path: `/orders/${r.orderId}`,
                vars: { ref: (0, shared_1.orderNumber)(r.order.number) },
            });
    }
    /** Items are back and the customer has the money. */
    async complete(tx, r, restock, reason) {
        await this.move(tx, r, shared_1.OPEN_RETURN, 'completed', reason);
        // No other return can finish on this order meanwhile: only one is ever open.
        const o = await tx.order.findUniqueOrThrow({ where: { id: r.orderId } });
        const online = o.paymentMethod === 'online';
        const left = o.subtotalPaise - o.returnedPaise;
        const commission = Math.round((o.commissionPaise * r.goodsPaise) / left);
        await tx.order.update({
            where: { id: o.id },
            data: {
                returnedPaise: { increment: r.goodsPaise },
                refundedPaise: { increment: r.refundPaise },
                commissionPaise: { decrement: commission },
                ...(left === r.goodsPaise ? { paymentStatus: 'refunded' } : {}),
            },
        });
        const items = [...r.items].sort((a, b) => (a.orderItem.variantId ?? '').localeCompare(b.orderItem.variantId ?? ''));
        for (const { orderItem: i, qty } of items) {
            await tx.orderItem.update({ where: { id: i.id }, data: { returnedQty: { increment: qty } } });
            if (restock && i.variantId)
                await tx.productVariant.update({
                    where: { id: i.variantId },
                    data: { stock: { increment: qty } },
                });
        }
        await this.ledger.post(tx, 'vendor', r.vendorId, {
            kind: 'refund',
            amountPaise: commission - r.discountPaise - (online ? r.refundPaise : 0),
            orderId: o.id,
            key: `return:${r.id}`,
        });
        if (online)
            await this.refunds.queue(tx, {
                checkoutId: o.checkoutId,
                orderId: o.id,
                returnId: r.id,
                amountPaise: r.refundPaise,
            });
    }
    job(r, as) {
        const { order: o } = r;
        const open = shared_1.OPEN_RETURN.includes(r.status);
        const show = open || as === 'staff';
        const view = (0, return_view_1.returnView)(r, false);
        return {
            ...view,
            orderId: o.id,
            orderNumber: (0, shared_1.orderNumber)(o.number),
            shopName: o.vendor.shopName,
            shopPhone: as === 'staff' ? o.vendor.phone : null,
            paidOnline: o.paymentMethod === 'online',
            customer: {
                name: o.shipName,
                phone: show ? o.shipPhone : `••••••${o.shipPhone.slice(-4)}`,
                address: show ? `${o.shipAddress} ${o.shipPincode}` : '',
            },
        };
    }
};
exports.ReturnsService = ReturnsService;
exports.ReturnsService = ReturnsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        orders_service_1.OrdersService,
        ledger_service_1.LedgerService,
        shop_settings_service_1.ShopSettingsService,
        audit_service_1.AuditService,
        refunds_service_1.RefundsService,
        alerts_service_1.AlertsService])
], ReturnsService);
//# sourceMappingURL=returns.service.js.map