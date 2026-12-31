import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type { Payment } from '@prisma/client';
import type { PaymentConfirm, PaymentStart } from '@nextzen/shared';
import { randomUUID } from 'node:crypto';
import { MockProvider, PAYMENT_PROVIDER, type PaymentProvider } from '../payments/provider';
import { RefundsService } from '../payments/refunds.service';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from './orders.service';

const SWEEP_MS = 60_000;
const HOUR = 3_600_000;
const WATCH_MS = 24 * HOUR; // money that arrives late is still noticed and sent back

/**
 * Paying a checkout online. The browser, the webhook and our own regular check all end in
 * `sync`, which asks the payment company what really happened. Nobody else is believed.
 */
@Injectable()
export class CheckoutPaymentsService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Payments');
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly refunds: RefundsService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider | null,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => {
      this.sweep().catch((e: unknown) => this.log.error(e));
    }, SWEEP_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  private company(): PaymentProvider {
    if (!this.provider) throw new BadRequestException('Online payment is not available');
    return this.provider;
  }

  private async mine(customerId: string, orderId: string): Promise<Payment> {
    const o = await this.prisma.order.findFirst({ where: { id: orderId, customerId } });
    const p = o && (await this.prisma.payment.findUnique({ where: { checkoutId: o.checkoutId } }));
    if (!p) throw new NotFoundException('Payment not found');
    return p;
  }

  /** Opens the payment, or opens it again after the customer closed the window. */
  async start(customerId: string, orderId: string): Promise<PaymentStart> {
    const company = this.company();
    let p = await this.mine(customerId, orderId);
    const waiting = await this.prisma.order.count({
      where: { id: orderId, status: 'payment_pending' },
    });
    const secondsLeft = Math.floor((p.payBy.getTime() - Date.now()) / 1000);
    if (!waiting || p.status !== 'created' || secondsLeft < 30)
      throw new ConflictException('The time to pay is over. Please order again.');
    if (!p.providerOrderId) {
      const id = await company.createOrder(p.amountPaise, randomUUID()).catch((e: unknown) => {
        this.log.error(e);
        throw new BadGatewayException('Online payment is not working right now. Please try again.');
      });
      // Two taps make two; the first one saved is used by both.
      await this.prisma.payment.updateMany({
        where: { id: p.id, providerOrderId: null },
        data: { providerOrderId: id },
      });
      p = await this.prisma.payment.findUniqueOrThrow({ where: { id: p.id } });
    }
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: customerId } });
    return {
      provider: company.name,
      keyId: company.keyId,
      providerOrderId: p.providerOrderId!,
      amountPaise: p.amountPaise,
      secondsLeft,
      customer: { name: user.name ?? '', phone: user.phone ?? '' },
    };
  }

  /** The browser says it was paid. */
  async confirm(customerId: string, orderId: string, b: PaymentConfirm) {
    const p = await this.mine(customerId, orderId);
    const ok =
      p.providerOrderId &&
      this.company().checkoutSignatureOk(p.providerOrderId, b.paymentId, b.signature);
    if (!ok) throw new BadRequestException('The payment could not be checked');
    await this.sync(p.id);
    return this.orders.get({ id: orderId }, 'customer');
  }

  /** Development only: does what the payment window would do. */
  async mockPay(customerId: string, orderId: string): Promise<PaymentConfirm> {
    if (!(this.provider instanceof MockProvider)) throw new NotFoundException();
    const p = await this.mine(customerId, orderId);
    if (!p.providerOrderId) throw new ConflictException('Start the payment first');
    return this.provider.pay(p.providerOrderId, p.amountPaise);
  }

  /** A message from the payment company. It only tells us where to look. */
  async webhook(raw: Buffer | undefined, signature: string): Promise<{ ok: true }> {
    if (!raw || !this.provider?.webhookSignatureOk(raw, signature))
      throw new BadRequestException('Bad signature');
    const e = JSON.parse(raw.toString('utf8')) as {
      event?: string;
      payload?: {
        payment?: { entity?: { id?: string; order_id?: string } };
        order?: { entity?: { id?: string } };
        refund?: { entity?: { id?: string } };
      };
    };
    const refundId = e.payload?.refund?.entity?.id;
    if (e.event === 'refund.failed' && refundId) await this.refunds.markFailed(refundId);
    const id = e.payload?.payment?.entity?.order_id ?? e.payload?.order?.entity?.id;
    if (!id) return { ok: true };
    const p = await this.prisma.payment.findUnique({ where: { providerOrderId: id } });
    const paidWith = e.payload?.payment?.entity?.id;
    if (e.event === 'payment.captured' && p?.status === 'paid' && paidWith !== p.providerPaymentId)
      this.log.error(`PAID TWICE: ${paidWith} came on top of payment ${p.id}. Refund it by hand.`);
    if (p) await this.sync(p.id); // an error here makes the company send the message again
    return { ok: true };
  }

  /** Brings one payment in line with what the payment company knows. */
  async sync(id: string, now = new Date()): Promise<void> {
    const p = await this.prisma.payment.findUniqueOrThrow({ where: { id } });
    if (p.status === 'paid') return;
    const late = p.payBy <= now;
    const orderId = this.provider?.name === p.provider ? p.providerOrderId : null;
    const find = async (status: 'captured' | 'authorized') => {
      const all = orderId ? await this.company().payments(orderId) : [];
      return all.find((x) => x.status === status && x.amountPaise === p.amountPaise);
    };
    let paid = await find('captured');
    const held = paid ? undefined : await find('authorized');
    // Held but too late: we do not take it, and the bank lets it go by itself.
    if (held && !late) {
      try {
        await this.company().capture(held);
        paid = held;
      } catch (e) {
        paid = await find('captured'); // the webhook and the browser can be here together
        if (!paid) throw e;
      }
    }
    if (paid) await this.settle(p, paid.id);
    else if (late) await this.expire(p, now);
  }

  private async settle(p: Payment, providerPaymentId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.orders.lockCheckout(tx, p.checkoutId);
      const { count } = await tx.payment.updateMany({
        where: { id: p.id, status: { not: 'paid' } },
        data: { status: 'paid', providerPaymentId, paidAt: new Date() },
      });
      if (count) await this.orders.paid(tx, p.checkoutId);
    });
    this.refunds.kick();
  }

  /** Not paid in time: the items go back on sale. We keep looking for late money for a day. */
  private async expire(p: Payment, now: Date): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.orders.lockCheckout(tx, p.checkoutId);
      const over = now.getTime() - p.payBy.getTime() > WATCH_MS;
      const { count } = await tx.payment.updateMany({
        where: { id: p.id, status: 'created' },
        data: over ? { status: 'expired' } : { nextCheckAt: new Date(now.getTime() + HOUR) },
      });
      if (count) await this.orders.notPaid(tx, p.checkoutId);
    });
  }

  async sweep(now = new Date()): Promise<void> {
    const due = await this.prisma.payment.findMany({
      where: { status: 'created', nextCheckAt: { lte: now } },
      select: { id: true },
      orderBy: { nextCheckAt: 'asc' },
      take: 100,
    });
    for (const { id } of due)
      // One that cannot be checked must not hold up the others.
      await this.sync(id, now).catch(async (e: unknown) => {
        this.log.error(e);
        const nextCheckAt = new Date(now.getTime() + 5 * 60_000);
        await this.prisma.payment.updateMany({ where: { id }, data: { nextCheckAt } });
      });
    await this.refunds.run(now);
  }
}
