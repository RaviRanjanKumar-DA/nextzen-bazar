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
exports.OrdersService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const shared_1 = require("@nextzen/shared");
const alerts_service_1 = require("../alerts/alerts.service");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const ledger_service_1 = require("../accounts/ledger.service");
const refunds_service_1 = require("../payments/refunds.service");
const cart_service_1 = require("./cart.service");
const coupons_service_1 = require("./coupons.service");
const return_view_1 = require("./return-view");
const shop_settings_service_1 = require("./shop-settings.service");
const MAX_CODE_MISSES = 5;
/** Shown in the reader's language by the website. */
const NOT_PAID = 'not_paid';
const include = {
    vendor: { select: { shopName: true, slug: true, phone: true, userId: true } },
    items: {
        orderBy: { id: 'asc' },
        include: {
            variant: {
                select: {
                    product: {
                        select: { slug: true, status: true, category: { select: { returnable: true } } },
                    },
                },
            },
            review: { select: { rating: true } },
        },
    },
    events: { orderBy: { createdAt: 'asc' } },
    returns: { orderBy: { createdAt: 'desc' }, include: return_view_1.returnInclude },
    refunds: { orderBy: { createdAt: 'desc' } },
};
let OrdersService = class OrdersService {
    prisma;
    cart;
    settings;
    audit;
    coupons;
    ledger;
    refunds;
    alerts;
    constructor(prisma, cart, settings, audit, coupons, ledger, refunds, alerts) {
        this.prisma = prisma;
        this.cart = cart;
        this.settings = settings;
        this.audit = audit;
        this.coupons = coupons;
        this.ledger = ledger;
        this.refunds = refunds;
        this.alerts = alerts;
    }
    // ─── Checkout ───
    /** One order per shop. Safe to retry: the same checkoutId returns the orders already made. */
    async checkout(customerId, b) {
        try {
            await this.prisma.$transaction(async (tx) => {
                // A second tap waits here until the first is finished, then finds its orders.
                await this.lockCheckout(tx, b.checkoutId);
                const made = await tx.order.count({ where: { customerId, checkoutId: b.checkoutId } });
                if (!made)
                    await this.placeOrders(tx, customerId, b);
            }, { timeout: 15_000 });
        }
        catch (e) {
            // Someone else's checkoutId.
            if (e instanceof client_1.Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
                throw new common_1.ConflictException('Please open the checkout page again');
            throw e;
        }
        return this.byCheckout(customerId, b.checkoutId);
    }
    async placeOrders(tx, customerId, b) {
        const address = await tx.address.findFirst({
            where: { id: b.addressId, userId: customerId, deletedAt: null },
            include: { city: true },
        });
        if (!address?.city)
            throw new common_1.BadRequestException('Choose a delivery address');
        if (b.coupon)
            await this.coupons.lock(tx, b.coupon);
        const ask = b.coupon ? { code: b.coupon, customerId } : undefined;
        const { quote, vendorIds, ownerIds, couponId } = await this.cart.price(b.items, address.city.slug, tx, ask);
        if (!quote.canOrder)
            throw new common_1.ConflictException({
                message: 'Some items in your cart changed. Please check your cart.',
                details: { reason: 'cart_changed' },
            });
        if (quote.coupon?.problem)
            throw new common_1.ConflictException({
                message: 'This coupon can no longer be used. Please check the new total.',
                details: { reason: 'coupon', problem: quote.coupon.problem },
            });
        if (quote.totalPaise !== b.expectedTotalPaise)
            throw new common_1.ConflictException({
                message: 'Prices changed. Please check the new total.',
                details: { reason: 'price_changed', totalPaise: quote.totalPaise },
            });
        if (ownerIds.has(customerId))
            throw new common_1.BadRequestException('You cannot order from your own shop');
        const online = b.paymentMethod === 'online';
        if (online && !quote.online.allowed)
            throw new common_1.BadRequestException('Online payment is not available for this order');
        if (!online && !quote.cod.allowed)
            throw new common_1.BadRequestException({
                message: 'Cash on delivery is not available for this amount',
                details: { reason: 'cod_not_allowed', maxPaise: quote.cod.maxPaise },
            });
        // Take the stock. Fixed order avoids deadlocks; the `gte` makes overselling impossible.
        const lines = quote.shops.flatMap((s) => s.lines);
        for (const l of [...lines].sort((x, y) => x.variantId.localeCompare(y.variantId))) {
            const { count } = await tx.productVariant.updateMany({
                where: { id: l.variantId, isActive: true, stock: { gte: l.qty } },
                data: { stock: { decrement: l.qty } },
            });
            if (!count)
                throw new common_1.ConflictException({
                    message: `${l.name} just went out of stock. Please check your cart.`,
                    details: { reason: 'cart_changed' },
                });
        }
        const { commissionPercent } = await this.settings.get();
        const status = online ? 'payment_pending' : 'placed';
        for (const s of quote.shops) {
            const made = await tx.order.create({
                include: { vendor: { select: { userId: true } } },
                data: {
                    checkoutId: b.checkoutId,
                    customerId,
                    vendorId: vendorIds.get(s.shopSlug),
                    cityId: address.city.id,
                    status,
                    paymentMethod: b.paymentMethod,
                    subtotalPaise: s.subtotalPaise,
                    deliveryPaise: s.deliveryPaise,
                    discountPaise: s.discountPaise,
                    ...(s.discountPaise ? { couponId, couponCode: b.coupon } : {}),
                    totalPaise: s.subtotalPaise + s.deliveryPaise - s.discountPaise,
                    commissionPaise: Math.round((s.subtotalPaise * commissionPercent) / 100),
                    shipName: address.name,
                    shipPhone: address.phone,
                    shipAddress: [
                        address.line1,
                        address.line2,
                        address.landmark && `Near ${address.landmark}`,
                        address.cityName,
                        address.state,
                    ]
                        .filter(Boolean)
                        .join(', '),
                    shipPincode: address.pincode,
                    note: b.note,
                    deliveryCode: String((0, node_crypto_1.randomInt)(0, 10_000)).padStart(4, '0'),
                    items: {
                        create: s.lines.map((l) => ({
                            variantId: l.variantId,
                            name: l.name,
                            variantLabel: l.variantLabel,
                            imageFileId: l.imageId,
                            pricePaise: l.pricePaise,
                            mrpPaise: l.mrpPaise,
                            qty: l.qty,
                        })),
                    },
                    events: { create: { status, actorId: customerId } },
                },
            });
            if (!online)
                await this.tellShop(tx, made);
        }
        if (online) {
            const payBy = new Date(Date.now() + shared_1.PAY_MINUTES * 60_000);
            const provider = this.refunds.setup().mode === 'mock' ? 'mock' : 'razorpay';
            await tx.payment.create({
                data: {
                    checkoutId: b.checkoutId,
                    customerId,
                    provider,
                    amountPaise: quote.totalPaise,
                    payBy,
                    nextCheckAt: payBy,
                },
            });
        }
        await tx.cartItem.deleteMany({
            where: { userId: customerId, variantId: { in: lines.map((l) => l.variantId) } },
        });
    }
    async byCheckout(customerId, checkoutId) {
        const rows = await this.prisma.order.findMany({
            where: { customerId, checkoutId },
            include,
            orderBy: { number: 'asc' },
        });
        const { returnDays } = await this.settings.get();
        return rows.map((r) => this.view(r, 'customer', returnDays));
    }
    // ─── Reading ───
    async list(where, q, as) {
        const digits = q.q?.replace(/\D/g, '') ?? '';
        const full = {
            ...where,
            // Shops never see an order that was not paid for.
            ...(as === 'vendor' ? { events: { some: { status: 'placed' } } } : {}),
            ...(q.status
                ? { status: q.status }
                : q.group === 'open'
                    ? {
                        status: {
                            in: [...shared_1.OPEN_ORDER, ...(as === 'customer' ? ['payment_pending'] : [])],
                        },
                    }
                    : q.group === 'done'
                        ? { status: { notIn: [...shared_1.OPEN_ORDER, 'payment_pending'] } }
                        : {}),
            ...(q.q
                ? {
                    OR: [
                        { shipName: { contains: q.q, mode: 'insensitive' } },
                        { vendor: { shopName: { contains: q.q, mode: 'insensitive' } } },
                        ...(digits.length >= 4 ? [{ shipPhone: { contains: digits } }] : []),
                        ...(digits && Number(digits) < 2 ** 31 ? [{ number: Number(digits) }] : []),
                    ],
                }
                : {}),
        };
        const [total, rows] = await Promise.all([
            this.prisma.order.count({ where: full }),
            this.prisma.order.findMany({
                where: full,
                include,
                // Shops work the oldest waiting order first.
                orderBy: { createdAt: as === 'vendor' && q.group === 'open' ? 'asc' : 'desc' },
                skip: (q.page - 1) * q.pageSize,
                take: q.pageSize,
            }),
        ]);
        const { returnDays } = await this.settings.get();
        const page = {
            items: rows.map((r) => this.view(r, as, returnDays)),
            total,
            page: q.page,
            pageSize: q.pageSize,
        };
        return page;
    }
    async get(where, as) {
        const [o, { returnDays }] = await Promise.all([
            this.find(this.prisma, where),
            this.settings.get(),
        ]);
        return this.view(o, as, returnDays);
    }
    async find(db, where) {
        const row = await db.order.findFirst({ where, include });
        if (!row)
            throw new common_1.NotFoundException('Order not found');
        return row;
    }
    // ─── Changing status ───
    async customerCancel(customerId, id, reason) {
        await this.prisma.$transaction(async (tx) => {
            const { checkoutId } = await this.find(tx, { id, customerId });
            await this.lockCheckout(tx, checkoutId); // a payment may be arriving right now
            const o = await this.find(tx, { id });
            if (!(0, shared_1.canCustomerCancel)(o.status))
                throw new common_1.ConflictException('This order is already packed or finished. Please call us for help.');
            if (o.status === 'payment_pending')
                await this.endUnpaid(tx, o.checkoutId, reason);
            else
                await this.move(tx, o, 'cancelled', customerId, reason);
        });
        this.refunds.kick();
        return this.get({ id }, 'customer');
    }
    async lockCheckout(tx, checkoutId) {
        await tx.$executeRaw `SELECT pg_advisory_xact_lock(hashtext(${checkoutId})::bigint)`;
    }
    // ─── Online payment (called by CheckoutPaymentsService under the checkout's lock) ───
    /** The money is here: the shops can start. Orders cancelled meanwhile are paid back. */
    async paid(tx, checkoutId) {
        for (const o of await tx.order.findMany({ where: { checkoutId }, include })) {
            if (o.status === 'payment_pending')
                await this.move(tx, o, 'placed', null, null);
            else if (o.status === 'cancelled') {
                await tx.order.update({ where: { id: o.id }, data: { paymentStatus: 'paid' } });
                await this.payBack(tx, o);
            }
        }
    }
    async notPaid(tx, checkoutId) {
        await this.endUnpaid(tx, checkoutId, NOT_PAID);
    }
    /** One payment covers the whole checkout, so its orders end together. */
    async endUnpaid(tx, checkoutId, reason) {
        const where = { checkoutId, status: 'payment_pending' };
        for (const o of await tx.order.findMany({ where, include }))
            await this.move(tx, o, 'cancelled', null, reason);
    }
    async payBack(tx, o) {
        const { id: orderId, checkoutId, totalPaise: amountPaise } = o;
        await this.refunds.queue(tx, { checkoutId, orderId, amountPaise });
        await tx.order.update({
            where: { id: orderId },
            data: { refundedPaise: amountPaise, paymentStatus: 'refunded' },
        });
    }
    async vendorUpdate(vendorId, actorId, id, b) {
        const o = await this.find(this.prisma, { id, vendorId });
        if (!shared_1.VENDOR_NEXT[o.status].includes(b.status))
            throw new common_1.ConflictException('This order has changed. Please refresh.');
        if (b.status === 'delivered')
            await this.checkCode(o, b.code);
        await this.prisma.$transaction((tx) => this.move(tx, o, b.status, actorId, b.status === 'rejected' ? b.reason : null));
        this.refunds.kick();
        return this.get({ id }, 'vendor');
    }
    /** Staff can close an order either way, always with a reason (kept in the audit log). */
    async adminUpdate(actorId, id, b) {
        await this.prisma.$transaction(async (tx) => {
            const o = await this.find(tx, { id });
            if (!shared_1.OPEN_ORDER.includes(o.status))
                throw new common_1.ConflictException('This order is already finished');
            await this.move(tx, o, b.status, actorId, b.reason);
            await this.audit.record({
                action: `order.${b.status}`,
                entityType: 'order',
                entityId: id,
                before: { status: o.status },
                after: { status: b.status, reason: b.reason },
            }, tx);
        });
        this.refunds.kick();
        return this.get({ id }, 'staff');
    }
    /** Misses are counted outside the status change, so a wrong guess is never rolled back. */
    async checkCode(o, code) {
        // Claim a try first: parallel guesses cannot get past the limit.
        const { count } = await this.prisma.order.updateMany({
            where: { id: o.id, deliveryCodeMisses: { lt: MAX_CODE_MISSES } },
            data: { deliveryCodeMisses: { increment: 1 } },
        });
        if (!count)
            throw new common_1.BadRequestException('Too many wrong codes. Please call support to finish it.');
        if (code !== o.deliveryCode)
            throw new common_1.BadRequestException('Wrong delivery code. Ask the customer to read it again.');
    }
    async move(tx, o, to, actorId, reason) {
        const paidOnline = o.paymentMethod === 'online' && o.paymentStatus === 'paid';
        const ended = to === 'cancelled' || to === 'rejected';
        // Only from the status we looked at, so two people cannot both act on it.
        const { count } = await tx.order.updateMany({
            where: { id: o.id, status: o.status },
            data: {
                status: to,
                statusReason: reason,
                ...(to === 'delivered'
                    ? { deliveredAt: new Date(), paymentStatus: 'paid' } // cash was collected
                    : {}),
                ...(to === 'placed' ? { paymentStatus: 'paid' } : {}),
                ...(ended ? { paymentStatus: 'void', commissionPaise: 0 } : {}),
            },
        });
        if (!count)
            throw new common_1.ConflictException('This order has changed. Please refresh.');
        await tx.orderEvent.create({ data: { orderId: o.id, status: to, note: reason, actorId } });
        await this.tell(tx, o, to, actorId, reason);
        if (ended && paidOnline)
            await this.payBack(tx, o);
        if (to === 'delivered') {
            // Cash: the shop has it. Online: we have it and owe it to the shop.
            if (paidOnline)
                await this.ledger.post(tx, 'vendor', o.vendorId, {
                    kind: 'sale',
                    amountPaise: o.totalPaise,
                    orderId: o.id,
                    key: `order:${o.id}:sale`,
                });
            await this.ledger.post(tx, 'vendor', o.vendorId, {
                kind: 'commission',
                amountPaise: -o.commissionPaise,
                orderId: o.id,
                key: `order:${o.id}:commission`,
            });
            await this.ledger.post(tx, 'vendor', o.vendorId, {
                kind: 'coupon',
                amountPaise: o.discountPaise,
                orderId: o.id,
                key: `order:${o.id}:coupon`,
            });
        }
        const items = [...o.items].sort((a, b) => (a.variantId ?? '').localeCompare(b.variantId ?? ''));
        for (const i of items) {
            if (!i.variantId)
                continue;
            if (ended)
                await tx.productVariant.update({
                    where: { id: i.variantId },
                    data: { stock: { increment: i.qty } },
                });
            if (to === 'delivered')
                await tx.product.updateMany({
                    where: { variants: { some: { id: i.variantId } } },
                    data: { soldCount: { increment: i.qty } },
                });
        }
    }
    async tellShop(tx, o) {
        const vars = { ref: (0, shared_1.orderNumber)(o.number), amount: (0, shared_1.formatINR)(o.totalPaise) };
        await this.alerts.add(tx, 'shop_order', o.vendor.userId, { path: '/vendor/orders', vars });
    }
    async tell(tx, o, to, by, reason) {
        if (to === 'placed')
            return this.tellShop(tx, o);
        const vars = { ref: (0, shared_1.orderNumber)(o.number) };
        const event = {
            accepted: 'order_accepted',
            rejected: 'order_rejected',
            out_for_delivery: 'order_out',
            delivered: 'order_delivered',
            cancelled: reason === NOT_PAID ? 'order_unpaid' : 'order_cancelled',
            packed: null, // too little news for a phone
            payment_pending: null,
        };
        // Whoever pays online and gives up knows it; only a missed deadline is news.
        const quiet = o.status === 'payment_pending' && reason !== NOT_PAID;
        if (event[to] && !quiet)
            await this.alerts.add(tx, event[to], o.customerId, { path: `/orders/${o.id}`, vars, by });
        if (to === 'cancelled' && o.status !== 'payment_pending')
            await this.alerts.add(tx, 'shop_order_cancelled', o.vendor.userId, {
                path: '/vendor/orders',
                vars,
                by,
            });
    }
    // ─── Reviews ───
    async review(customerId, orderId, itemId, b) {
        try {
            await this.prisma.$transaction(async (tx) => {
                const item = await tx.orderItem.findFirst({
                    where: { id: itemId, orderId, order: { customerId, status: 'delivered' } },
                    include: { variant: { select: { productId: true } } },
                });
                if (!item?.variant)
                    throw new common_1.NotFoundException('You can review items after they are delivered');
                const { productId } = item.variant;
                await tx.productReview.create({
                    data: { ...b, productId, orderItemId: itemId, userId: customerId },
                });
                await tx.$executeRaw `
          UPDATE products SET rating_sum = rating_sum + ${b.rating}, rating_count = rating_count + 1,
            rating_avg_100 = round((rating_sum + ${b.rating}) * 100.0 / (rating_count + 1))
          WHERE id = ${productId}::uuid`;
            });
        }
        catch (e) {
            if (e instanceof client_1.Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
                throw new common_1.ConflictException('You have already reviewed this item');
            throw e;
        }
        return this.get({ id: orderId, customerId }, 'customer');
    }
    view(o, as, returnDays) {
        const open = shared_1.OPEN_ORDER.includes(o.status);
        // Shops do not need a customer's number and address once the order is finished.
        const hide = as === 'vendor' && !open;
        return {
            id: o.id,
            number: (0, shared_1.orderNumber)(o.number),
            status: o.status,
            statusReason: o.statusReason,
            paymentMethod: o.paymentMethod,
            paymentStatus: o.paymentStatus,
            subtotalPaise: o.subtotalPaise,
            deliveryPaise: o.deliveryPaise,
            discountPaise: o.discountPaise,
            couponCode: o.couponCode,
            totalPaise: o.totalPaise,
            refundedPaise: o.refundedPaise,
            createdAt: o.createdAt.toISOString(),
            deliveredAt: o.deliveredAt?.toISOString() ?? null,
            shopName: o.vendor.shopName,
            shopSlug: o.vendor.slug,
            shopPhone: as === 'staff' || (as === 'customer' && open) ? o.vendor.phone : null,
            ship: {
                name: o.shipName,
                phone: hide ? `••••••${o.shipPhone.slice(-4)}` : o.shipPhone,
                address: hide ? '' : o.shipAddress,
                pincode: o.shipPincode,
            },
            note: o.note,
            items: o.items.map((i) => ({
                id: i.id,
                name: i.name,
                variantLabel: i.variantLabel,
                imageId: i.imageFileId,
                pricePaise: i.pricePaise,
                mrpPaise: i.mrpPaise,
                qty: i.qty,
                productSlug: i.variant?.product.status === 'active' ? i.variant.product.slug : null,
                rating: i.review?.rating ?? null,
                returnedQty: i.returnedQty,
                canChangeMind: !!i.variant?.product.category.returnable,
            })),
            events: o.events.map((e) => ({
                status: e.status,
                note: e.note,
                createdAt: e.createdAt.toISOString(),
            })),
            deliveryCode: as === 'customer' && open ? o.deliveryCode : null,
            commissionPaise: as === 'customer' ? null : o.commissionPaise,
            returnUntil: o.deliveredAt && (0, shared_1.returnUntil)(o.deliveredAt, returnDays).toISOString(),
            returns: o.returns.map((r) => (0, return_view_1.returnView)(r, as === 'customer')),
            payBy: as === 'customer' && o.status === 'payment_pending'
                ? new Date(o.createdAt.getTime() + shared_1.PAY_MINUTES * 60_000).toISOString()
                : null,
            refunds: o.refunds.map((r) => ({
                amountPaise: r.amountPaise,
                status: r.status,
                createdAt: r.createdAt.toISOString(),
                doneAt: r.doneAt?.toISOString() ?? null,
            })),
        };
    }
};
exports.OrdersService = OrdersService;
exports.OrdersService = OrdersService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        cart_service_1.CartService,
        shop_settings_service_1.ShopSettingsService,
        audit_service_1.AuditService,
        coupons_service_1.CouponsService,
        ledger_service_1.LedgerService,
        refunds_service_1.RefundsService,
        alerts_service_1.AlertsService])
], OrdersService);
//# sourceMappingURL=orders.service.js.map