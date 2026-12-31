import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  formatINR,
  orderNumber,
  type AdminRefund,
  type Paged,
  type PaymentSetup,
  type RefundListQuery,
} from '@nextzen/shared';
import { AlertsService } from '../alerts/alerts.service';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { PAYMENT_PROVIDER, RefusedError, type PaymentProvider } from './provider';

type Tx = Prisma.TransactionClient;
const MAX_ATTEMPTS = 8; // about four days with the waits below
const waitMs = (attempt: number) => Math.min(24, 0.1 * 4 ** attempt) * 3_600_000;

/** Gives money back through the payment company, and keeps trying until it works. */
@Injectable()
export class RefundsService {
  private readonly log = new Logger('Refunds');

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly alerts: AlertsService,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider | null,
  ) {}

  setup(): PaymentSetup {
    return { mode: this.provider?.mode ?? 'off', webhook: !!this.provider?.hasWebhook };
  }

  /** In the same transaction as the cancellation or return, so it can never be forgotten. */
  async queue(
    tx: Tx,
    r: { checkoutId: string; orderId: string; returnId?: string; amountPaise: number },
  ): Promise<void> {
    const { checkoutId, ...data } = r;
    const p = await tx.payment.findUniqueOrThrow({ where: { checkoutId } });
    await tx.refund.create({ data: { ...data, paymentId: p.id } });
  }

  /** Sends what is due. Safe on several servers: each refund is claimed first. */
  async run(now = new Date()): Promise<void> {
    if (!this.provider) return;
    const due = await this.prisma.refund.findMany({
      where: { status: 'pending', nextTryAt: { lte: now } },
      include: { payment: true },
      orderBy: { nextTryAt: 'asc' },
      take: 50,
    });
    for (const r of due) {
      const attempts = r.attempts + 1;
      const { count } = await this.prisma.refund.updateMany({
        where: { id: r.id, status: 'pending', attempts: r.attempts },
        data: { attempts, nextTryAt: new Date(now.getTime() + waitMs(attempts)) },
      });
      if (!count) continue;
      try {
        if (r.payment.provider !== this.provider.name || !r.payment.providerPaymentId)
          throw new RefusedError('The payment was made with another payment company');
        const id = await this.provider.refund(
          r.payment.providerPaymentId,
          r.amountPaise,
          r.id,
          `${r.id}-${r.refusals}`,
        );
        await this.finish(r.id, id);
      } catch (e) {
        const error = (e as Error).message.slice(0, 255);
        this.log.warn(`refund ${r.id} attempt ${attempts}: ${error}`);
        await this.prisma.refund.updateMany({
          where: { id: r.id, status: 'pending' },
          data: {
            error,
            ...(e instanceof RefusedError ? { refusals: { increment: 1 } } : {}),
            ...(attempts >= MAX_ATTEMPTS ? { status: 'failed' as const } : {}),
          },
        });
        if (attempts >= MAX_ATTEMPTS) await this.tellStaff(r.id);
      }
    }
  }

  /** Right after a cancellation or return, without making anybody wait for it. */
  kick(): void {
    void this.run().catch((e: unknown) => this.log.error(e));
  }

  private async finish(id: string, providerRefundId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.refund.update({
        where: { id },
        data: { providerRefundId, status: 'done', doneAt: new Date(), error: null },
      });
      await this.tellSent(tx, id);
    });
  }

  private async tellSent(tx: Tx, id: string): Promise<void> {
    const { order: o, amountPaise } = await tx.refund.findUniqueOrThrow({
      where: { id },
      include: { order: { select: { id: true, number: true, customerId: true } } },
    });
    await this.alerts.add(tx, 'refund_sent', o.customerId, {
      path: `/orders/${o.id}`,
      vars: { ref: orderNumber(o.number), amount: formatINR(amountPaise) },
    });
  }

  private async tellStaff(id: string): Promise<void> {
    const r = await this.prisma.refund.findUniqueOrThrow({
      where: { id },
      include: { order: { select: { number: true } } },
    });
    const to = await this.alerts.staff(this.prisma, 'payouts.manage');
    await this.alerts.add(this.prisma, 'staff_refund', to, {
      path: '/admin/refunds',
      vars: { ref: orderNumber(r.order.number), amount: formatINR(r.amountPaise) },
    });
  }

  /** The payment company can still fail a refund it had accepted. */
  async markFailed(providerRefundId: string): Promise<void> {
    const r = await this.prisma.refund.findUnique({ where: { providerRefundId } });
    if (!r) return;
    const { count } = await this.prisma.refund.updateMany({
      where: { id: r.id, status: { not: 'failed' }, reference: null },
      data: { status: 'failed', doneAt: null, error: 'The bank did not accept the refund' },
    });
    if (count) await this.tellStaff(r.id);
  }

  // ─── Staff ───

  async list(q: RefundListQuery): Promise<Paged<AdminRefund>> {
    const where: Prisma.RefundWhereInput = q.group === 'open' ? { status: { not: 'done' } } : {};
    const [total, rows] = await Promise.all([
      this.prisma.refund.count({ where }),
      this.prisma.refund.findMany({
        where,
        include: {
          payment: { select: { providerPaymentId: true } },
          order: { select: { number: true, shipName: true, shipPhone: true } },
        },
        // Failed first, those need somebody.
        orderBy: [
          ...(q.group === 'open' ? [{ status: 'desc' as const }] : []),
          { createdAt: 'desc' },
        ],
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);
    return {
      items: rows.map((r) => ({
        id: r.id,
        orderNumber: orderNumber(r.order.number),
        customer: { name: r.order.shipName, phone: r.order.shipPhone },
        amountPaise: r.amountPaise,
        status: r.status,
        paymentId: r.payment.providerPaymentId,
        error: r.error,
        reference: r.reference,
        createdAt: r.createdAt.toISOString(),
        doneAt: r.doneAt?.toISOString() ?? null,
      })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  async retry(id: string): Promise<{ ok: true }> {
    const r = await this.prisma.refund.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Refund not found');
    const { count } = await this.prisma.refund.updateMany({
      where: { id, status: 'failed' },
      data: {
        status: 'pending',
        attempts: 0,
        nextTryAt: new Date(),
        // Accepted and failed later: needs a fresh request. If we never got an answer the key
        // must stay the same, because the money may already have gone.
        ...(r.providerRefundId ? { providerRefundId: null, refusals: { increment: 1 } } : {}),
      },
    });
    if (!count) throw new ConflictException('This refund is not waiting for you');
    await this.run();
    return { ok: true };
  }

  /** Staff sent the money another way. Only for failed ones, or it could be paid twice. */
  async markDone(id: string, reference: string): Promise<{ ok: true }> {
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.refund.findUnique({ where: { id } });
      if (!r) throw new NotFoundException('Refund not found');
      const { count } = await tx.refund.updateMany({
        where: { id, status: 'failed' },
        data: { status: 'done', doneAt: new Date(), reference },
      });
      if (!count) throw new ConflictException('This refund is not waiting for you');
      await this.audit.record(
        { action: 'refund.by_hand', entityType: 'refund', entityId: id, after: { reference } },
        tx,
      );
      await this.tellSent(tx, id);
    });
    return { ok: true };
  }
}
