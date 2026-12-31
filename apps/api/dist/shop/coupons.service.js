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
exports.CouponsService = void 0;
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const shared_1 = require("@nextzen/shared");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const LIVE = { status: { notIn: ['cancelled', 'rejected'] } };
const running = (now = new Date()) => ({
    isActive: true,
    AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    ],
});
let CouponsService = class CouponsService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    /** Offers shown to everyone at checkout. */
    async open() {
        const rows = await this.prisma.coupon.findMany({
            where: { ...running(), isPublic: true },
            orderBy: { minOrderPaise: 'asc' },
            take: 20,
        });
        return rows.map((c) => ({
            code: c.code,
            titleEn: c.titleEn,
            titleHi: c.titleHi,
            kind: c.kind,
            value: c.value,
            maxDiscountPaise: c.maxDiscountPaise,
            minOrderPaise: c.minOrderPaise,
            firstOrderOnly: c.firstOrderOnly,
            endsAt: c.endsAt?.toISOString() ?? null,
        }));
    }
    /** Two checkouts with the same code run one after the other, so limits hold. */
    async lock(tx, code) {
        await tx.$executeRaw `SELECT pg_advisory_xact_lock(hashtext(${`coupon:${code}`})::bigint)`;
    }
    async apply(ask, subtotalPaise, db = this.prisma) {
        const c = await db.coupon.findFirst({ where: { ...running(), code: ask.code } });
        const problem = c ? await this.problem(db, c, ask.customerId, subtotalPaise) : 'unknown';
        return {
            id: c?.id ?? null,
            applied: {
                code: ask.code,
                titleEn: c?.titleEn ?? '',
                titleHi: c?.titleHi ?? '',
                problem,
                minOrderPaise: c?.minOrderPaise ?? 0,
            },
            discountPaise: c && !problem ? (0, shared_1.couponDiscount)(c, subtotalPaise) : 0,
        };
    }
    async problem(db, c, customerId, subtotalPaise) {
        // One checkout can make several orders; it counts as one use.
        const uses = async (where) => (await db.order.findMany({
            where: { ...where, couponId: c.id, ...LIVE },
            distinct: ['checkoutId'],
            select: { id: true },
        })).length;
        if (c.firstOrderOnly && (await db.order.count({ where: { customerId, ...LIVE } })))
            return 'first_order';
        if ((await uses({ customerId })) >= c.perCustomer)
            return 'used';
        if (c.maxUses && (await uses({})) >= c.maxUses)
            return 'used_up';
        return subtotalPaise < c.minOrderPaise ? 'min_order' : null;
    }
    // ─── Staff ───
    async list() {
        const [rows, uses] = await Promise.all([
            this.prisma.coupon.findMany({ orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }] }),
            this.prisma.$queryRaw `
        SELECT coupon_id AS id, count(DISTINCT checkout_id)::int AS uses,
          sum(discount_paise)::float8 AS given
        FROM orders WHERE coupon_id IS NOT NULL AND status NOT IN ('cancelled', 'rejected')
        GROUP BY 1`,
        ]);
        const by = new Map(uses.map((u) => [u.id, u]));
        return rows.map(({ createdAt: _c, updatedAt: _u, ...c }) => ({
            ...c,
            startsAt: c.startsAt?.toISOString() ?? null,
            endsAt: c.endsAt?.toISOString() ?? null,
            uses: by.get(c.id)?.uses ?? 0,
            givenPaise: by.get(c.id)?.given ?? 0,
        }));
    }
    async save(b, id) {
        const old = id ? await this.prisma.coupon.findUnique({ where: { id } }) : null;
        if (id && !old)
            throw new common_1.NotFoundException('Coupon not found');
        try {
            await this.prisma.$transaction(async (tx) => {
                const c = old
                    ? await tx.coupon.update({ where: { id: old.id }, data: b })
                    : await tx.coupon.create({ data: b });
                await this.audit.record({
                    action: old ? 'coupon.update' : 'coupon.create',
                    entityType: 'coupon',
                    entityId: c.id,
                    before: old ?? undefined,
                    after: b,
                }, tx);
            });
        }
        catch (e) {
            if (e instanceof client_1.Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
                throw new common_1.ConflictException('There is already a coupon with this code');
            throw e;
        }
        return this.list();
    }
};
exports.CouponsService = CouponsService;
exports.CouponsService = CouponsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], CouponsService);
//# sourceMappingURL=coupons.service.js.map