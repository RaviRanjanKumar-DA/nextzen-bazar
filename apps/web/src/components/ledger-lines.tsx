'use client';

import { formatDateTimeIST, formatINR, type PartnerAccount } from '@nextzen/shared';
import { cn } from '@/lib/utils';
import { useI18n } from './i18n-provider';
import { Pager } from './shop/pager';

/** Every line of a partner's account, newest first. */
export function LedgerLines({
  a,
  staff,
  onPage,
}: {
  a: PartnerAccount;
  staff?: boolean; // "they paid us" instead of "you paid"
  onPage: (p: number) => void;
}) {
  const { t, locale } = useI18n();
  if (!a.total) return <p className="text-text-muted">{t('payouts.none')}</p>;
  return (
    <>
      <ul className="divide-y divide-border">
        {a.lines.map((l) => (
          <li key={l.id} className="flex justify-between gap-3 py-2">
            <span>
              <span className="font-semibold">
                {staff && (l.kind === 'received' || l.kind === 'paid_out')
                  ? t(`adminOffers.${l.kind}`)
                  : t(`payouts.${l.kind}`)}
              </span>
              {l.ref && ` · ${l.ref}`}
              <span className="block text-sm text-text-muted">
                {formatDateTimeIST(l.createdAt, locale)}
                {l.note && ` · ${l.note}`}
              </span>
            </span>
            <span
              className={cn(
                'font-semibold whitespace-nowrap',
                l.amountPaise < 0 ? 'text-danger' : 'text-success',
              )}
            >
              {l.amountPaise < 0 ? '−' : '+'} {formatINR(Math.abs(l.amountPaise))}
            </span>
          </li>
        ))}
      </ul>
      <Pager {...a} onPage={onPage} />
    </>
  );
}
