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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RefundsService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const alerts_service_1 = require("../alerts/alerts.service");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const provider_1 = require("./provider");
const MAX_ATTEMPTS = 8; // about four days with the waits below
const waitMs = (attempt) => Math.min(24, 0.1 * 4 ** attempt) * 3_600_000;
/** Gives money back through the payment company, and keeps trying until it works. */
let RefundsService = class RefundsService {
    prisma;
    audit;
    alerts;
    provider;
    log = new common_1.Logger('Refunds');
    constructor(prisma, audit, alerts, provider) {
        this.prisma = prisma;
        this.audit = audit;
        this.alerts = alerts;
        this.provider = provider;
    }
    setup() {
        return { mode: this.provider?.mode ?? 'off', webhook: !!this.provider?.hasWebhook };
    }
    /** In the same transaction as the cancellation or return, so it can never be forgotten. */
    async queue(tx, r) {
        const { checkoutId, ...data } = r;
        const p = await tx.payment.findUniqueOrThrow({ where: { checkoutId } });
        await tx.refund.create({ data: { ...data, paymentId: p.id } });
    }
    /** Sends what is due. Safe on several servers: each refund is claimed first. */
    async run(now = new Date()) {
        if (!this.provider)
            return;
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
            if (!count)
                continue;
            try {
                if (r.payment.provider !== this.provider.name || !r.payment.providerPaymentId)
                    throw new provider_1.RefusedError('The payment was made with another payment company');
                const id = await this.provider.refund(r.payment.providerPaymentId, r.amountPaise, r.id, `${r.id}-${r.refusals}`);
                await this.finish(r.id, id);
            }
            catch (e) {
                const error = e.message.slice(0, 255);
                this.log.warn(`refund ${r.id} attempt ${attempts}: ${error}`);
                await this.prisma.refund.updateMany({
                    where: { id: r.id, status: 'pending' },
                    data: {
                        error,
                        ...(e instanceof provider_1.RefusedError ? { refusals: { increment: 1 } } : {}),
                        ...(attempts >= MAX_ATTEMPTS ? { status: 'failed' } : {}),
                    },
                });
                if (attempts >= MAX_ATTEMPTS)
                    await this.tellStaff(r.id);
            }
        }
    }
    /** Right after a cancellation or return, without making anybody wait for it. */
    kick() {
        void this.run().catch((e) => this.log.error(e));
    }
    async finish(id, providerRefundId) {
        await this.prisma.$transaction(async (tx) => {
            await tx.refund.update({
                where: { id },
                data: { providerRefundId, status: 'done', doneAt: new Date(), error: null },
            });
            await this.tellSent(tx, id);
        });
    }
    async tellSent(tx, id) {
        const { order: o, amountPaise } = await tx.refund.findUniqueOrThrow({
            where: { id },
            include: { order: { select: { id: true, number: true, customerId: true } } },
        });
        await this.alerts.add(tx, 'refund_sent', o.customerId, {
            path: `/orders/${o.id}`,
            vars: { ref: (0, shared_1.orderNumber)(o.number), amount: (0, shared_1.formatINR)(amountPaise) },
        });
    }
    async tellStaff(id) {
        const r = await this.prisma.refund.findUniqueOrThrow({
            where: { id },
            include: { order: { select: { number: true } } },
        });
        const to = await this.alerts.staff(this.prisma, 'payouts.manage');
        await this.alerts.add(this.prisma, 'staff_refund', to, {
            path: '/admin/refunds',
            vars: { ref: (0, shared_1.orderNumber)(r.order.number), amount: (0, shared_1.formatINR)(r.amountPaise) },
        });
    }
    /** The payment company can still fail a refund it had accepted. */
    async markFailed(providerRefundId) {
        const r = await this.prisma.refund.findUnique({ where: { providerRefundId } });
        if (!r)
            return;
        const { count } = await this.prisma.refund.updateMany({
            where: { id: r.id, status: { not: 'failed' }, reference: null },
            data: { status: 'failed', doneAt: null, error: 'The bank did not accept the refund' },
        });
        if (count)
            await this.tellStaff(r.id);
    }
    // ─── Staff ───
    async list(q) {
        const where = q.group === 'open' ? { status: { not: 'done' } } : {};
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
                    ...(q.group === 'open' ? [{ status: 'desc' }] : []),
                    { createdAt: 'desc' },
                ],
                skip: (q.page - 1) * q.pageSize,
                take: q.pageSize,
            }),
        ]);
        return {
            items: rows.map((r) => ({
                id: r.id,
                orderNumber: (0, shared_1.orderNumber)(r.order.number),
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
    async retry(id) {
        const r = await this.prisma.refund.findUnique({ where: { id } });
        if (!r)
            throw new common_1.NotFoundException('Refund not found');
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
        if (!count)
            throw new common_1.ConflictException('This refund is not waiting for you');
        await this.run();
        return { ok: true };
    }
    /** Staff sent the money another way. Only for failed ones, or it could be paid twice. */
    async markDone(id, reference) {
        await this.prisma.$transaction(async (tx) => {
            const r = await tx.refund.findUnique({ where: { id } });
            if (!r)
                throw new common_1.NotFoundException('Refund not found');
            const { count } = await tx.refund.updateMany({
                where: { id, status: 'failed' },
                data: { status: 'done', doneAt: new Date(), reference },
            });
            if (!count)
                throw new common_1.ConflictException('This refund is not waiting for you');
            await this.audit.record({ action: 'refund.by_hand', entityType: 'refund', entityId: id, after: { reference } }, tx);
            await this.tellSent(tx, id);
        });
        return { ok: true };
    }
};
exports.RefundsService = RefundsService;
exports.RefundsService = RefundsService = __decorate([
    (0, common_1.Injectable)(),
    __param(3, (0, common_1.Inject)(provider_1.PAYMENT_PROVIDER)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService,
        alerts_service_1.AlertsService, Object])
], RefundsService);
//# sourceMappingURL=refunds.service.js.map