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
exports.LedgerService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const shared_1 = require("@nextzen/shared");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const PAGE = 20;
const UPI = { upiId: 'accounts.upi_id', upiName: 'accounts.upi_name' };
const partner = (type, id) => type === 'vendor' ? { vendorId: id } : { providerId: id };
/** Money between us and each shop or worker. Lines are only ever added. */
let LedgerService = class LedgerService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    /** Call it in the same transaction as the sale, job or return it belongs to. */
    async post(tx, type, id, e) {
        if (e.amountPaise)
            await tx.ledgerEntry.create({ data: { ...partner(type, id), ...e } });
    }
    async account(type, id, page) {
        const where = partner(type, id);
        const select = { payoutUpi: true };
        const [who, sum, rows, settings] = await Promise.all([
            type === 'vendor'
                ? this.prisma.vendor.findUnique({ where: { id }, select })
                : this.prisma.serviceProvider.findUnique({ where: { id }, select }),
            this.prisma.ledgerEntry.aggregate({ where, _sum: { amountPaise: true }, _count: true }),
            this.prisma.ledgerEntry.findMany({
                where,
                orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
                skip: (page - 1) * PAGE,
                take: PAGE,
                include: { order: { select: { number: true } }, booking: { select: { number: true } } },
            }),
            this.settings(),
        ]);
        if (!who)
            throw new common_1.NotFoundException('Account not found');
        return {
            balancePaise: sum._sum.amountPaise ?? 0,
            upiId: who.payoutUpi,
            payTo: settings.upiId ? { upiId: settings.upiId, name: settings.upiName } : null,
            lines: rows.map((r) => ({
                id: r.id,
                kind: r.kind,
                amountPaise: r.amountPaise,
                ref: r.order
                    ? (0, shared_1.orderNumber)(r.order.number)
                    : r.booking
                        ? (0, shared_1.bookingNumber)(r.booking.number)
                        : r.reference,
                note: r.note,
                createdAt: r.createdAt.toISOString(),
            })),
            total: sum._count,
            page,
            pageSize: PAGE,
        };
    }
    async setUpi(type, id, upiId) {
        const { upiId: before } = await this.account(type, id, 1);
        await this.prisma.$transaction(async (tx) => {
            const args = { where: { id }, data: { payoutUpi: upiId } };
            if (type === 'vendor')
                await tx.vendor.update(args);
            else
                await tx.serviceProvider.update(args);
            await this.audit.record({
                action: `${type}.payout_upi`,
                entityType: type,
                entityId: id,
                before: { upiId: before },
                after: { upiId },
            }, tx);
        });
        return this.account(type, id, 1);
    }
    // ─── Staff ───
    /** Largest open balances first, whichever way the money goes. */
    async list(q) {
        const [table, name, column] = q.type === 'vendor'
            ? [client_1.Prisma.sql `vendors`, client_1.Prisma.sql `p.shop_name`, client_1.Prisma.sql `vendor_id`]
            : [client_1.Prisma.sql `service_providers`, client_1.Prisma.sql `p.name`, client_1.Prisma.sql `provider_id`];
        const digits = q.q?.replace(/\D/g, '') ?? '';
        const like = `%${(q.q ?? '').replace(/[\\%_]/g, '\\$&')}%`;
        const rows = await this.prisma.$queryRaw `
      SELECT p.id, ${name} AS name, p.phone, c.name_en AS city, p.payout_upi AS "upiId",
        coalesce(l.balance, 0)::float8 AS "balancePaise", (count(*) OVER ())::int AS total
      FROM ${table} p JOIN cities c ON c.id = p.city_id
      LEFT JOIN (
        SELECT ${column} AS id, sum(amount_paise) AS balance FROM ledger_entries GROUP BY 1
      ) l ON l.id = p.id
      WHERE (p.status IN ('approved', 'suspended') OR l.id IS NOT NULL)
        AND (${name} ILIKE ${like} OR (${digits.length >= 4} AND p.phone LIKE ${`%${digits}%`}))
      ORDER BY abs(coalesce(l.balance, 0)) DESC, name, p.id
      LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`;
        return {
            items: rows.map(({ total: _, ...r }) => ({ type: q.type, ...r })),
            total: rows[0]?.total ?? 0,
            page: q.page,
            pageSize: q.pageSize,
        };
    }
    /** Money received, money paid out, or a correction. The same requestId is booked once. */
    async record(actorId, type, id, e) {
        await this.account(type, id, 1); // must exist
        const { requestId, kind, note } = e;
        const reference = e.kind === 'adjustment' ? undefined : e.reference;
        const amountPaise = e.kind === 'paid_out' ? -e.amountPaise : e.amountPaise;
        const data = { ...partner(type, id), kind, amountPaise, reference, note, actorId };
        try {
            await this.prisma.$transaction(async (tx) => {
                await tx.ledgerEntry.create({ data: { ...data, key: `staff:${requestId}` } });
                await this.audit.record({ action: `account.${kind}`, entityType: type, entityId: id, after: data }, tx);
            });
        }
        catch (err) {
            const again = err instanceof client_1.Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
            if (!again)
                throw err;
        }
        return this.account(type, id, 1);
    }
    async settings() {
        const rows = await this.prisma.appSetting.findMany({
            where: { key: { in: Object.values(UPI) } },
        });
        const text = (key) => {
            const v = rows.find((r) => r.key === key)?.value;
            return typeof v === 'string' ? v : '';
        };
        return { upiId: text(UPI.upiId), upiName: text(UPI.upiName) };
    }
    async saveSettings(actorId, s) {
        const before = await this.settings();
        await this.prisma.$transaction(async (tx) => {
            for (const k of ['upiId', 'upiName']) {
                const data = { value: s[k], updatedBy: actorId };
                const key = UPI[k];
                await tx.appSetting.upsert({ where: { key }, update: data, create: { key, ...data } });
            }
            await this.audit.record({
                action: 'settings.accounts.update',
                entityType: 'setting',
                entityId: 'accounts',
                before,
                after: s,
            }, tx);
        });
        return this.settings();
    }
};
exports.LedgerService = LedgerService;
exports.LedgerService = LedgerService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], LedgerService);
//# sourceMappingURL=ledger.service.js.map