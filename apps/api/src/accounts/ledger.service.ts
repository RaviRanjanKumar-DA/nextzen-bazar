import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  bookingNumber,
  orderNumber,
  type AccountListQuery,
  type AccountSettings,
  type LedgerEntryData,
  type LedgerKind,
  type Paged,
  type PartnerAccount,
  type PartnerBalance,
  type PartnerType,
} from '@nextzen/shared';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';

type Tx = Prisma.TransactionClient;
const PAGE = 20;
const UPI = { upiId: 'accounts.upi_id', upiName: 'accounts.upi_name' } as const;
const partner = (type: PartnerType, id: string) =>
  type === 'vendor' ? { vendorId: id } : { providerId: id };

/** Money between us and each shop or worker. Lines are only ever added. */
@Injectable()
export class LedgerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Call it in the same transaction as the sale, job or return it belongs to. */
  async post(
    tx: Tx,
    type: PartnerType,
    id: string,
    e: {
      kind: LedgerKind;
      amountPaise: number;
      key: string;
      orderId?: string;
      bookingId?: string;
    },
  ): Promise<void> {
    if (e.amountPaise) await tx.ledgerEntry.create({ data: { ...partner(type, id), ...e } });
  }

  async account(type: PartnerType, id: string, page: number): Promise<PartnerAccount> {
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
    if (!who) throw new NotFoundException('Account not found');
    return {
      balancePaise: sum._sum.amountPaise ?? 0,
      upiId: who.payoutUpi,
      payTo: settings.upiId ? { upiId: settings.upiId, name: settings.upiName } : null,
      lines: rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        amountPaise: r.amountPaise,
        ref: r.order
          ? orderNumber(r.order.number)
          : r.booking
            ? bookingNumber(r.booking.number)
            : r.reference,
        note: r.note,
        createdAt: r.createdAt.toISOString(),
      })),
      total: sum._count,
      page,
      pageSize: PAGE,
    };
  }

  async setUpi(type: PartnerType, id: string, upiId: string): Promise<PartnerAccount> {
    const { upiId: before } = await this.account(type, id, 1);
    await this.prisma.$transaction(async (tx) => {
      const args = { where: { id }, data: { payoutUpi: upiId } };
      if (type === 'vendor') await tx.vendor.update(args);
      else await tx.serviceProvider.update(args);
      await this.audit.record(
        {
          action: `${type}.payout_upi`,
          entityType: type,
          entityId: id,
          before: { upiId: before },
          after: { upiId },
        },
        tx,
      );
    });
    return this.account(type, id, 1);
  }

  // ─── Staff ───

  /** Largest open balances first, whichever way the money goes. */
  async list(q: AccountListQuery): Promise<Paged<PartnerBalance>> {
    const [table, name, column] =
      q.type === 'vendor'
        ? [Prisma.sql`vendors`, Prisma.sql`p.shop_name`, Prisma.sql`vendor_id`]
        : [Prisma.sql`service_providers`, Prisma.sql`p.name`, Prisma.sql`provider_id`];
    const digits = q.q?.replace(/\D/g, '') ?? '';
    const like = `%${(q.q ?? '').replace(/[\\%_]/g, '\\$&')}%`;
    const rows = await this.prisma.$queryRaw<(Omit<PartnerBalance, 'type'> & { total: number })[]>`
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
  async record(
    actorId: string,
    type: PartnerType,
    id: string,
    e: LedgerEntryData,
  ): Promise<PartnerAccount> {
    await this.account(type, id, 1); // must exist
    const { requestId, kind, note } = e;
    const reference = e.kind === 'adjustment' ? undefined : e.reference;
    const amountPaise = e.kind === 'paid_out' ? -e.amountPaise : e.amountPaise;
    const data = { ...partner(type, id), kind, amountPaise, reference, note, actorId };
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.ledgerEntry.create({ data: { ...data, key: `staff:${requestId}` } });
        await this.audit.record(
          { action: `account.${kind}`, entityType: type, entityId: id, after: data },
          tx,
        );
      });
    } catch (err) {
      const again = err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
      if (!again) throw err;
    }
    return this.account(type, id, 1);
  }

  async settings(): Promise<AccountSettings> {
    const rows = await this.prisma.appSetting.findMany({
      where: { key: { in: Object.values(UPI) } },
    });
    const text = (key: string) => {
      const v = rows.find((r) => r.key === key)?.value;
      return typeof v === 'string' ? v : '';
    };
    return { upiId: text(UPI.upiId), upiName: text(UPI.upiName) };
  }

  async saveSettings(actorId: string, s: AccountSettings): Promise<AccountSettings> {
    const before = await this.settings();
    await this.prisma.$transaction(async (tx) => {
      for (const k of ['upiId', 'upiName'] as const) {
        const data = { value: s[k], updatedBy: actorId };
        const key = UPI[k];
        await tx.appSetting.upsert({ where: { key }, update: data, create: { key, ...data } });
      }
      await this.audit.record(
        {
          action: 'settings.accounts.update',
          entityType: 'setting',
          entityId: 'accounts',
          before,
          after: s,
        },
        tx,
      );
    });
    return this.settings();
  }
}
