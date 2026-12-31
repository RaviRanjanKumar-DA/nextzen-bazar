'use client';

import {
  formatDateTimeIST,
  formatINR,
  telLink,
  type ReturnJob,
  type ReturnStatus,
} from '@nextzen/shared';
import type { ReactNode } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Card } from '@/components/ui/card';
import { formatPhone } from '@/lib/auth-utils';
import { cn } from '@/lib/utils';

const COLOR: Record<ReturnStatus, string> = {
  requested: 'bg-accent text-on-accent',
  approved: 'bg-surface-alt text-info',
  rejected: 'bg-surface-alt text-danger',
  cancelled: 'bg-surface-alt text-text-muted',
  completed: 'bg-surface-alt text-success',
};
export function ReturnChip({ status }: { status: ReturnStatus }) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        'rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap',
        COLOR[status],
      )}
    >
      {t(`returns.${status}`)}
    </span>
  );
}

/** One return as shops and staff see it; the buttons are passed in. */
export function ReturnCard({ r, children }: { r: ReturnJob; children?: ReactNode }) {
  const { t, locale } = useI18n();
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{r.orderNumber}</h2>
          <p className="text-sm text-text-muted">{formatDateTimeIST(r.createdAt, locale)}</p>
        </div>
        <ReturnChip status={r.status} />
      </div>
      <ul className="border-y border-border py-2">
        {r.items.map((i) => (
          <li key={`${i.name} ${i.variantLabel}`}>
            <b>{i.qty} ×</b> {i.name} ({i.variantLabel})
          </li>
        ))}
      </ul>
      <p>
        <b>{t(`returns.${r.reason}`)}</b>
        {r.note && ` · “${r.note}”`}
      </p>
      <p className="font-bold">
        {t(r.paidOnline ? 'pay.returnTaken' : 'returns.payBack', {
          amount: formatINR(r.refundPaise),
        })}
      </p>
      <p className="text-sm text-text-muted">
        {r.shopPhone && (
          <>
            {t('adminShop.shop')}: {r.shopName}{' '}
            <a href={telLink(r.shopPhone)} className="text-primary hover:underline">
              {formatPhone(r.shopPhone)}
            </a>
            <br />
          </>
        )}
        {t('shop.customer')}: {r.customer.name}{' '}
        {r.customer.address ? (
          <a href={telLink(r.customer.phone)} className="text-primary hover:underline">
            {formatPhone(r.customer.phone)}
          </a>
        ) : (
          r.customer.phone
        )}
        {r.customer.address && `, ${r.customer.address}`}
      </p>
      {r.statusReason && <p className="text-sm text-danger">{r.statusReason}</p>}
      {children}
    </Card>
  );
}
