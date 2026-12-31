import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  canCustomerCancel,
  formatINR,
  OPEN_ORDER,
  orderNumber,
  PAY_MINUTES,
  returnUntil,
  VENDOR_NEXT,
  type AdminOrderUpdate,
  type CheckoutData,
  type OrderListQuery,
  type OrderStatus,
  type OrderView,
  type Paged,
  type VendorOrderUpdate,
} from '@nextzen/shared';
import { AlertsService } from '../alerts/alerts.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { LedgerService } from '../accounts/ledger.service';
import { RefundsService } from '../payments/refunds.service';
import { CartService } from './cart.service';
import { CouponsService } from './coupons.service';
import { returnInclude, returnView } from './return-view';
import { ShopSettingsService } from './shop-settings.service';

type Tx = Prisma.TransactionClient;
type Viewer = 'customer' | 'vendor' | 'staff';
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
  returns: { orderBy: { createdAt: 'desc' }, include: returnInclude },
  refunds: { orderBy: { createdAt: 'desc' } },
} satisfies Prisma.OrderInclude;
type Row = Prisma.OrderGetPayload<{ include: typeof include }>;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cart: CartService,
    private readonly settings: ShopSettingsService,
    private readonly audit: AuditService,
    private readonly coupons: CouponsService,
    private readonly ledger: LedgerService,
    private readonly refunds: RefundsService,
    private readonly alerts: AlertsService,
  ) {}

  // ─── Checkout ───

  /** One order per shop. Safe to retry: the same checkoutId returns the orders already made. */
  async checkout(customerId: string, b: CheckoutData): Promise<OrderView[]> {
    try {
      await this.prisma.$transaction(
        async (tx) => {
          // A second tap waits here until the first is finished, then finds its orders.
          await this.lockCheckout(tx, b.checkoutId);
          const made = await tx.order.count({ where: { customerId, checkoutId: b.checkoutId } });
          if (!made) await this.placeOrders(tx, customerId, b);
        },
        { timeout: 15_000 },
      );
    } catch (e) {
      // Someone else's checkoutId.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException('Please open the checkout page again');
      throw e;
    }
    return this.byCheckout(customerId, b.checkoutId);
  }

  private async placeOrders(tx: Tx, customerId: string, b: CheckoutData): Promise<void> {
    const address = await tx.address.findFirst({
      where: { id: b.addressId, userId: customerId, deletedAt: null },
      include: { city: true },
    });
    if (!address?.city) throw new BadRequestException('Choose a delivery address');
    if (b.coupon) await this.coupons.lock(tx, b.coupon);
    const ask = b.coupon ? { code: b.coupon, customerId } : undefined;
    const { quote, vendorIds, ownerIds, couponId } = await this.cart.price(
      b.items,
      address.city.slug,
      tx,
      ask,
    );
    if (!quote.canOrder)
      throw new ConflictException({
        message: 'Some items in your cart changed. Please check your cart.',
        details: { reason: 'cart_changed' },
      });
    if (quote.coupon?.problem)
      throw new ConflictException({
        message: 'This coupon can no longer be used. Please check the new total.',
        details: { reason: 'coupon', problem: quote.coupon.problem },
      });
    if (quote.totalPaise !== b.expectedTotalPaise)
      throw new ConflictException({
        message: 'Prices changed. Please check the new total.',
        details: { reason: 'price_changed', totalPaise: quote.totalPaise },
      });
    if (ownerIds.has(customerId))
      throw new BadRequestException('You cannot order from your own shop');
    const online = b.paymentMethod === 'online';
    if (online && !quote.online.allowed)
      throw new BadRequestException('Online payment is not available for this order');
    if (!online && !quote.cod.allowed)
      throw new BadRequestException({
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
        throw new ConflictException({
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
          vendorId: vendorIds.get(s.shopSlug)!,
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
          deliveryCode: String(randomInt(0, 10_000)).padStart(4, '0'),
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
      if (!online) await this.tellShop(tx, made);
    }
    if (online) {
      const payBy = new Date(Date.now() + PAY_MINUTES * 60_000);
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

  private async byCheckout(customerId: string, checkoutId: string): Promise<OrderView[]> {
    const rows = await this.prisma.order.findMany({
      where: { customerId, checkoutId },
      include,
      orderBy: { number: 'asc' },
    });
    const { returnDays } = await this.settings.get();
    return rows.map((r) => this.view(r, 'customer', returnDays));
  }

  // ─── Reading ───

  async list(where: Prisma.OrderWhereInput, q: OrderListQuery, as: Viewer) {
    const digits = q.q?.replace(/\D/g, '') ?? '';
    const full: Prisma.OrderWhereInput = {
      ...where,
      // Shops never see an order that was not paid for.
      ...(as === 'vendor' ? { events: { some: { status: 'placed' } } } : {}),
      ...(q.status
        ? { status: q.status }
        : q.group === 'open'
          ? {
              status: {
                in: [...OPEN_ORDER, ...(as === 'customer' ? ['payment_pending' as const] : [])],
              },
            }
          : q.group === 'done'
            ? { status: { notIn: [...OPEN_ORDER, 'payment_pending'] } }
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
    const page: Paged<OrderView> = {
      items: rows.map((r) => this.view(r, as, returnDays)),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
    return page;
  }

  async get(where: Prisma.OrderWhereInput, as: Viewer): Promise<OrderView> {
    const [o, { returnDays }] = await Promise.all([
      this.find(this.prisma, where),
      this.settings.get(),
    ]);
    return this.view(o, as, returnDays);
  }

  private async find(db: Tx, where: Prisma.OrderWhereInput): Promise<Row> {
    const row = await db.order.findFirst({ where, include });
    if (!row) throw new NotFoundException('Order not found');
    return row;
  }

  // ─── Changing status ───

  async customerCancel(customerId: string, id: string, reason: string): Promise<OrderView> {
    await this.prisma.$transaction(async (tx) => {
      const { checkoutId } = await this.find(tx, { id, customerId });
      await this.lockCheckout(tx, checkoutId); // a payment may be arriving right now
      const o = await this.find(tx, { id });
      if (!canCustomerCancel(o.status))
        throw new ConflictException(
          'This order is already packed or finished. Please call us for help.',
        );
      if (o.status === 'payment_pending') await this.endUnpaid(tx, o.checkoutId, reason);
      else await this.move(tx, o, 'cancelled', customerId, reason);
    });
    this.refunds.kick();
    return this.get({ id }, 'customer');
  }

  async lockCheckout(tx: Tx, checkoutId: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${checkoutId}, 0))`;
  }

  // ─── Online payment (called by CheckoutPaymentsService under the checkout's lock) ───

  /** The money is here: the shops can start. Orders cancelled meanwhile are paid back. */
  async paid(tx: Tx, checkoutId: string): Promise<void> {
    for (const o of await tx.order.findMany({ where: { checkoutId }, include })) {
      if (o.status === 'payment_pending') await this.move(tx, o, 'placed', null, null);
      else if (o.status === 'cancelled') {
        await tx.order.update({ where: { id: o.id }, data: { paymentStatus: 'paid' } });
        await this.payBack(tx, o);
      }
    }
  }

  async notPaid(tx: Tx, checkoutId: string): Promise<void> {
    await this.endUnpaid(tx, checkoutId, NOT_PAID);
  }

  /** One payment covers the whole checkout, so its orders end together. */
  private async endUnpaid(tx: Tx, checkoutId: string, reason: string): Promise<void> {
    const where = { checkoutId, status: 'payment_pending' as const };
    for (const o of await tx.order.findMany({ where, include }))
      await this.move(tx, o, 'cancelled', null, reason);
  }

  private async payBack(tx: Tx, o: Row): Promise<void> {
    const { id: orderId, checkoutId, totalPaise: amountPaise } = o;
    await this.refunds.queue(tx, { checkoutId, orderId, amountPaise });
    await tx.order.update({
      where: { id: orderId },
      data: { refundedPaise: amountPaise, paymentStatus: 'refunded' },
    });
  }

  async vendorUpdate(
    vendorId: string,
    actorId: string,
    id: string,
    b: VendorOrderUpdate,
  ): Promise<OrderView> {
    const o = await this.find(this.prisma, { id, vendorId });
    if (!VENDOR_NEXT[o.status].includes(b.status))
      throw new ConflictException('This order has changed. Please refresh.');
    if (b.status === 'delivered') await this.checkCode(o, b.code);
    await this.prisma.$transaction((tx) =>
      this.move(tx, o, b.status, actorId, b.status === 'rejected' ? b.reason : null),
    );
    this.refunds.kick();
    return this.get({ id }, 'vendor');
  }

  /** Staff can close an order either way, always with a reason (kept in the audit log). */
  async adminUpdate(actorId: string, id: string, b: AdminOrderUpdate): Promise<OrderView> {
    await this.prisma.$transaction(async (tx) => {
      const o = await this.find(tx, { id });
      if (!OPEN_ORDER.includes(o.status))
        throw new ConflictException('This order is already finished');
      await this.move(tx, o, b.status, actorId, b.reason);
      await this.audit.record(
        {
          action: `order.${b.status}`,
          entityType: 'order',
          entityId: id,
          before: { status: o.status },
          after: { status: b.status, reason: b.reason },
        },
        tx,
      );
    });
    this.refunds.kick();
    return this.get({ id }, 'staff');
  }

  /** Misses are counted outside the status change, so a wrong guess is never rolled back. */
  private async checkCode(o: Row, code: string): Promise<void> {
    // Claim a try first: parallel guesses cannot get past the limit.
    const { count } = await this.prisma.order.updateMany({
      where: { id: o.id, deliveryCodeMisses: { lt: MAX_CODE_MISSES } },
      data: { deliveryCodeMisses: { increment: 1 } },
    });
    if (!count)
      throw new BadRequestException('Too many wrong codes. Please call support to finish it.');
    if (code !== o.deliveryCode)
      throw new BadRequestException('Wrong delivery code. Ask the customer to read it again.');
  }

  private async move(
    tx: Tx,
    o: Row,
    to: OrderStatus,
    actorId: string | null,
    reason: string | null,
  ): Promise<void> {
    const paidOnline = o.paymentMethod === 'online' && o.paymentStatus === 'paid';
    const ended = to === 'cancelled' || to === 'rejected';
    // Only from the status we looked at, so two people cannot both act on it.
    const { count } = await tx.order.updateMany({
      where: { id: o.id, status: o.status },
      data: {
        status: to,
        statusReason: reason,
        ...(to === 'delivered'
          ? { deliveredAt: new Date(), paymentStatus: 'paid' as const } // cash was collected
          : {}),
        ...(to === 'placed' ? { paymentStatus: 'paid' as const } : {}),
        ...(ended ? { paymentStatus: 'void' as const, commissionPaise: 0 } : {}),
      },
    });
    if (!count) throw new ConflictException('This order has changed. Please refresh.');
    await tx.orderEvent.create({ data: { orderId: o.id, status: to, note: reason, actorId } });

    await this.tell(tx, o, to, actorId, reason);
    if (ended && paidOnline) await this.payBack(tx, o);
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
      if (!i.variantId) continue;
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

  private async tellShop(
    tx: Tx,
    o: { number: number; totalPaise: number; vendor: { userId: string } },
  ): Promise<void> {
    const vars = { ref: orderNumber(o.number), amount: formatINR(o.totalPaise) };
    await this.alerts.add(tx, 'shop_order', o.vendor.userId, { path: '/vendor/orders', vars });
  }

  private async tell(tx: Tx, o: Row, to: OrderStatus, by: string | null, reason: string | null) {
    if (to === 'placed') return this.tellShop(tx, o);
    const vars = { ref: orderNumber(o.number) };
    const event = {
      accepted: 'order_accepted',
      rejected: 'order_rejected',
      out_for_delivery: 'order_out',
      delivered: 'order_delivered',
      cancelled: reason === NOT_PAID ? 'order_unpaid' : 'order_cancelled',
      packed: null, // too little news for a phone
      payment_pending: null,
    } as const;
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

  async review(
    customerId: string,
    orderId: string,
    itemId: string,
    b: { rating: number; comment?: string },
  ): Promise<OrderView> {
    try {
      await this.prisma.$transaction(async (tx) => {
        const item = await tx.orderItem.findFirst({
          where: { id: itemId, orderId, order: { customerId, status: 'delivered' } },
          include: { variant: { select: { productId: true } } },
        });
        if (!item?.variant)
          throw new NotFoundException('You can review items after they are delivered');
        const { productId } = item.variant;
        await tx.productReview.create({
          data: { ...b, productId, orderItemId: itemId, userId: customerId },
        });
        await tx.$executeRaw`
          UPDATE products SET rating_sum = rating_sum + ${b.rating}, rating_count = rating_count + 1,
            rating_avg_100 = round((rating_sum + ${b.rating}) * 100.0 / (rating_count + 1))
          WHERE id = ${productId}::uuid`;
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException('You have already reviewed this item');
      throw e;
    }
    return this.get({ id: orderId, customerId }, 'customer');
  }

  private view(o: Row, as: Viewer, returnDays: number): OrderView {
    const open = OPEN_ORDER.includes(o.status);
    // Shops do not need a customer's number and address once the order is finished.
    const hide = as === 'vendor' && !open;
    return {
      id: o.id,
      number: orderNumber(o.number),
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
      returnUntil: o.deliveredAt && returnUntil(o.deliveredAt, returnDays).toISOString(),
      returns: o.returns.map((r) => returnView(r, as === 'customer')),
      payBy:
        as === 'customer' && o.status === 'payment_pending'
          ? new Date(o.createdAt.getTime() + PAY_MINUTES * 60_000).toISOString()
          : null,
      refunds: o.refunds.map((r) => ({
        amountPaise: r.amountPaise,
        status: r.status,
        createdAt: r.createdAt.toISOString(),
        doneAt: r.doneAt?.toISOString() ?? null,
      })),
    };
  }
}
