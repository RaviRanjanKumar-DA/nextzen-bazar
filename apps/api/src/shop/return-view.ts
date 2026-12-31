import type { Prisma } from '@prisma/client';
import type { ReturnView } from '@nextzen/shared';

export const returnInclude = {
  items: {
    include: {
      orderItem: { select: { id: true, name: true, variantLabel: true, variantId: true } },
    },
  },
} satisfies Prisma.ReturnRequestInclude;
export type ReturnRow = Prisma.ReturnRequestGetPayload<{ include: typeof returnInclude }>;

/** `withCode`: only for the customer, who tells it once the money is back. */
export const returnView = (r: ReturnRow, withCode: boolean): ReturnView => ({
  id: r.id,
  status: r.status,
  reason: r.reason,
  note: r.note,
  statusReason: r.statusReason,
  refundPaise: r.refundPaise,
  items: r.items.map(({ orderItem: i, qty }) => ({
    name: i.name,
    variantLabel: i.variantLabel,
    qty,
  })),
  createdAt: r.createdAt.toISOString(),
  closedAt: r.closedAt?.toISOString() ?? null,
  returnCode: withCode && r.status === 'approved' ? r.code : null,
});
