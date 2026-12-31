import { randomInt } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  OPEN_RETURN,
  orderNumber,
  returnUntil,
  splitAmount,
  type AdminReturnUpdate,
  type OrderView,
  type Paged,
  type ReturnJob,
  type ReturnListQuery,
  type ReturnRequestData,
  type ReturnStatus,
  type ReturnView,
  type VendorReturnUpdate,
} from '@nextzen/shared';
import { LedgerService } from '../accounts/ledger.service';
import { AlertsService } from '../alerts/alerts.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { RefundsService } from '../payments/refunds.service';
import { OrdersService } from './orders.service';
import { returnInclude, returnView } from './return-view';
import { ShopSettingsService } from './shop-settings.service';

type Tx = Prisma.TransactionClient;
const MAX_CODE_MISSES = 5;
const jobInclude = {
  ...returnInclude,
  order: { include: { vendor: { select: { shopName: true, phone: true, userId: true } } } },
} satisfies Prisma.ReturnRequestInclude;
type JobRow = Prisma.ReturnRequestGetPayload<{ include: typeof jobInclude }>;
const changed = () => new ConflictException('This return has changed. Please refresh.');

/**
 * Returns. The shop collects the items, and the customer then tells a 4-digit code. Cash orders:
 * the shop gives the money back first. Paid online: we send it back and take it from the shop.
 */
@Injectable()
export class ReturnsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly ledger: LedgerService,
    private readonly settings: ShopSettingsService,
    private readonly audit: AuditService,
    private readonly refunds: RefundsService,
    private readonly alerts: AlertsService,
  ) {}

  // ─── Customer ───

  async request(customerId: string, orderId: string, b: ReturnRequestData): Promise<OrderView> {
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
    if (!o) throw new NotFoundException('Order not found');
    const { returnDays } = await this.settings.get();
    if (o.status !== 'delivered' || !o.deliveredAt)
      throw new BadRequestException('You can return items after they are delivered');
    if (returnUntil(o.deliveredAt, returnDays) < new Date())
      throw new BadRequestException('The time to return this order is over. Please call us.');

    let goodsPaise = 0;
    for (const { itemId, qty } of b.items) {
      const i = o.items.find((x) => x.id === itemId);
      if (!i || qty > i.qty - i.returnedQty)
        throw new BadRequestException('Please choose the items again');
      if (b.reason === 'changed_mind' && !i.variant?.product.category.returnable)
        throw new BadRequestException(`${i.name} can be returned only if something is wrong`);
      goodsPaise += i.pricePaise * qty;
    }
    // The coupon was shared over all items, so each one is worth a little less than its price.
    const left = o.subtotalPaise - o.returnedPaise - goodsPaise;
    const [, discountPaise] = splitAmount(o.discountPaise, [o.returnedPaise, goodsPaise, left]);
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
            refundPaise: goodsPaise - discountPaise! + delivery,
            code: String(randomInt(0, 10_000)).padStart(4, '0'),
            items: { create: b.items.map((i) => ({ orderItemId: i.itemId, qty: i.qty })) },
          },
        });
        await this.alerts.add(tx, 'shop_return', o.vendor.userId, {
          path: '/vendor/returns',
          vars: { ref: orderNumber(o.number) },
        });
      });
    } catch (e) {
      // The database allows one open return per order.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException('There is already a return going on for this order');
      throw e;
    }
    return this.orders.get({ id: orderId }, 'customer');
  }

  async cancel(customerId: string, orderId: string, id: string): Promise<OrderView> {
    const r = await this.find({ id, orderId, order: { customerId } });
    await this.prisma.$transaction((tx) => this.move(tx, r, OPEN_RETURN, 'cancelled', null));
    return this.orders.get({ id: orderId }, 'customer');
  }

  // ─── Shop and staff ───

  async list(
    where: Prisma.ReturnRequestWhereInput,
    q: ReturnListQuery,
    as: 'vendor' | 'staff',
  ): Promise<Paged<ReturnJob>> {
    const full: Prisma.ReturnRequestWhereInput = {
      ...where,
      ...(q.group === 'all'
        ? {}
        : { status: q.group === 'open' ? { in: [...OPEN_RETURN] } : { notIn: [...OPEN_RETURN] } }),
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

  async vendorUpdate(vendorId: string, id: string, u: VendorReturnUpdate): Promise<ReturnJob> {
    const r = await this.find({ id, vendorId });
    if (u.status === 'completed') {
      if (r.status !== 'approved') throw changed();
      await this.checkCode(r, u.code);
      await this.prisma.$transaction((tx) => this.complete(tx, r, u.restock, null));
    } else {
      const why = u.status === 'rejected' ? u.reason : null;
      await this.prisma.$transaction((tx) => this.move(tx, r, ['requested'], u.status, why));
    }
    this.refunds.kick();
    return this.job(await this.find({ id }), 'vendor');
  }

  async adminUpdate(id: string, u: AdminReturnUpdate): Promise<ReturnJob> {
    const r = await this.find({ id });
    try {
      await this.prisma.$transaction(async (tx) => {
        if (u.status === 'completed') {
          if (!OPEN_RETURN.includes(r.status)) throw changed();
          await this.complete(tx, r, u.restock, u.reason);
        } else if (u.status === 'approved') {
          // Overruling a "no" from the shop: the order must not have changed since.
          if (r.status === 'rejected') await this.checkStillFits(tx, r);
          await this.move(tx, r, ['requested', 'rejected'], 'approved', u.reason);
        } else await this.move(tx, r, OPEN_RETURN, 'rejected', u.reason);
        await this.audit.record(
          {
            action: `return.${u.status}`,
            entityType: 'return',
            entityId: id,
            before: { status: r.status },
            after: u,
          },
          tx,
        );
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException('There is already another return going on for this order');
      throw e;
    }
    this.refunds.kick();
    return this.job(await this.find({ id }), 'staff');
  }

  private async checkStillFits(tx: Tx, r: JobRow): Promise<void> {
    const later = await tx.returnRequest.count({
      where: { orderId: r.orderId, status: 'completed', closedAt: { gt: r.createdAt } },
    });
    if (later)
      throw new ConflictException(
        'Other items were returned since. Ask the customer to try again.',
      );
  }

  private async find(where: Prisma.ReturnRequestWhereInput): Promise<JobRow> {
    const r = await this.prisma.returnRequest.findFirst({ where, include: jobInclude });
    if (!r) throw new NotFoundException('Return not found');
    return r;
  }

  /** Misses are counted outside the status change, so a wrong guess is never rolled back. */
  private async checkCode(r: JobRow, code: string): Promise<void> {
    const { count } = await this.prisma.returnRequest.updateMany({
      where: { id: r.id, codeMisses: { lt: MAX_CODE_MISSES } },
      data: { codeMisses: { increment: 1 } },
    });
    if (!count)
      throw new BadRequestException('Too many wrong codes. Please call support to finish it.');
    if (code !== r.code)
      throw new BadRequestException('Wrong code. Ask the customer to read it again.');
  }

  private async move(
    tx: Tx,
    r: JobRow,
    from: readonly ReturnStatus[],
    to: ReturnStatus,
    reason: string | null,
  ): Promise<void> {
    if (!from.includes(r.status)) throw changed();
    // Only from the status we looked at, so two people cannot both act on it.
    const { count } = await tx.returnRequest.updateMany({
      where: { id: r.id, status: r.status },
      data: {
        status: to,
        statusReason: reason,
        closedAt: OPEN_RETURN.includes(to) ? null : new Date(),
      },
    });
    if (!count) throw changed();
    if (to !== 'requested' && to !== 'cancelled')
      await this.alerts.add(tx, `return_${to}`, r.order.customerId, {
        path: `/orders/${r.orderId}`,
        vars: { ref: orderNumber(r.order.number) },
      });
  }

  /** Items are back and the customer has the money. */
  private async complete(tx: Tx, r: JobRow, restock: boolean, reason: string | null) {
    await this.move(tx, r, OPEN_RETURN, 'completed', reason);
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
        ...(left === r.goodsPaise ? { paymentStatus: 'refunded' as const } : {}),
      },
    });
    const items = [...r.items].sort((a, b) =>
      (a.orderItem.variantId ?? '').localeCompare(b.orderItem.variantId ?? ''),
    );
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

  private job(r: JobRow, as: 'vendor' | 'staff'): ReturnJob {
    const { order: o } = r;
    const open = OPEN_RETURN.includes(r.status);
    const show = open || as === 'staff';
    const view: ReturnView = returnView(r, false);
    return {
      ...view,
      orderId: o.id,
      orderNumber: orderNumber(o.number),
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
}
