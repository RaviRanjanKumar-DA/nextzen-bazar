import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type Coupon } from '@prisma/client';
import {
  couponDiscount,
  type AdminCoupon,
  type AppliedCoupon,
  type CouponData,
  type CouponProblem,
  type CouponView,
} from '@nextzen/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

type Tx = Prisma.TransactionClient;
const LIVE = { status: { notIn: ['cancelled', 'rejected'] } } satisfies Prisma.OrderWhereInput;
const running = (now = new Date()) =>
  ({
    isActive: true,
    AND: [
      { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
      { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    ],
  }) satisfies Prisma.CouponWhereInput;

/** What a customer typed in, and who they are. */
export interface CouponAsk {
  code: string;
  customerId: string;
}
export interface CouponResult {
  id: string | null;
  applied: AppliedCoupon;
  discountPaise: number;
}

@Injectable()
export class CouponsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Offers shown to everyone at checkout. */
  async open(): Promise<CouponView[]> {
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
  async lock(tx: Tx, code: string): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`coupon:${code}`}, 0))`;
  }

  async apply(ask: CouponAsk, subtotalPaise: number, db: Tx = this.prisma): Promise<CouponResult> {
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
      discountPaise: c && !problem ? couponDiscount(c, subtotalPaise) : 0,
    };
  }

  private async problem(
    db: Tx,
    c: Coupon,
    customerId: string,
    subtotalPaise: number,
  ): Promise<CouponProblem | null> {
    // One checkout can make several orders; it counts as one use.
    const uses = async (where: Prisma.OrderWhereInput) =>
      (
        await db.order.findMany({
          where: { ...where, couponId: c.id, ...LIVE },
          distinct: ['checkoutId'],
          select: { id: true },
        })
      ).length;
    if (c.firstOrderOnly && (await db.order.count({ where: { customerId, ...LIVE } })))
      return 'first_order';
    if ((await uses({ customerId })) >= c.perCustomer) return 'used';
    if (c.maxUses && (await uses({})) >= c.maxUses) return 'used_up';
    return subtotalPaise < c.minOrderPaise ? 'min_order' : null;
  }

  // ─── Staff ───

  async list(): Promise<AdminCoupon[]> {
    const [rows, uses] = await Promise.all([
      this.prisma.coupon.findMany({ orderBy: [{ isActive: 'desc' }, { createdAt: 'desc' }] }),
      this.prisma.$queryRaw<{ id: string; uses: number; given: number }[]>`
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

  async save(b: CouponData, id?: string): Promise<AdminCoupon[]> {
    const old = id ? await this.prisma.coupon.findUnique({ where: { id } }) : null;
    if (id && !old) throw new NotFoundException('Coupon not found');
    try {
      await this.prisma.$transaction(async (tx) => {
        const c = old
          ? await tx.coupon.update({ where: { id: old.id }, data: b })
          : await tx.coupon.create({ data: b });
        await this.audit.record(
          {
            action: old ? 'coupon.update' : 'coupon.create',
            entityType: 'coupon',
            entityId: c.id,
            before: old ?? undefined,
            after: b,
          },
          tx,
        );
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new ConflictException('There is already a coupon with this code');
      throw e;
    }
    return this.list();
  }
}
