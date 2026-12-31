'use client';

import {
  formatDateTimeIST,
  formatINR,
  telLink,
  VENDOR_NEXT,
  type OrderView,
  type Paged,
  type VendorOrderUpdate,
} from '@nextzen/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { EmptyState, StatusChip } from '@/components/shop/bits';
import { Pager } from '@/components/shop/pager';
import { ReasonForm } from '@/components/shop/reason-form';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { useAction, useLoad } from '@/lib/use-load';

const REFRESH_MS = 20_000;

function OrderCard({ o, onChange }: { o: OrderView; onChange: () => void }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [rejecting, setRejecting] = useState(false);
  const [code, setCode] = useState('');
  const next = VENDOR_NEXT[o.status];
  const move = (b: VendorOrderUpdate) =>
    void run(() => api.post(`/vendor/orders/${o.id}/status`, b)).then((ok) => ok && onChange());
  const step = next.find((s) => s !== 'rejected');
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">{o.number}</h2>
          <p className="text-sm text-text-muted">{formatDateTimeIST(o.createdAt, locale)}</p>
        </div>
        <StatusChip t={t} status={o.status} />
      </div>
      <ul className="divide-y divide-border border-y border-border">
        {o.items.map((i) => (
          <li key={i.id} className="flex justify-between gap-3 py-2">
            <span>
              <b>{i.qty} ×</b> {i.name} ({i.variantLabel})
            </span>
            <span>{formatINR(i.pricePaise * i.qty)}</span>
          </li>
        ))}
      </ul>
      <p className="flex flex-wrap justify-between gap-2">
        <span className="font-bold">
          {t(o.paymentMethod === 'online' ? 'pay.dontCollect' : 'vendor.collect', {
            amount: formatINR(o.totalPaise),
          })}
        </span>
        <span className="text-sm text-text-muted">
          {t('vendor.commission', { amount: formatINR(o.commissionPaise ?? 0) })}
        </span>
      </p>
      {o.discountPaise > 0 && (
        <p className="text-sm font-semibold text-success">
          {t('payouts.couponLine', { amount: formatINR(o.discountPaise) })}
        </p>
      )}
      <div>
        <p className="font-semibold">
          {o.ship.name} · {formatPhone(o.ship.phone)}
        </p>
        {o.ship.address && (
          <p className="text-text-muted">
            {o.ship.address} {o.ship.pincode}
          </p>
        )}
        {o.note && <p className="mt-1 font-semibold">“{o.note}”</p>}
        {o.statusReason && <p className="mt-1 text-danger">{o.statusReason}</p>}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {next.length > 0 && !rejecting && (
        <div className="flex flex-wrap items-center gap-2">
          {step === 'delivered' ? (
            <form
              className="flex gap-2"
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                move({ status: 'delivered', code });
              }}
            >
              <Input
                required
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                aria-label={t('vendor.askCode')}
                placeholder={t('vendor.askCode')}
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <Button disabled={busy} className="whitespace-nowrap">
                {t('vendor.do_delivered')}
              </Button>
            </form>
          ) : (
            (step === 'accepted' || step === 'packed' || step === 'out_for_delivery') && (
              <Button disabled={busy} onClick={() => move({ status: step })}>
                {t(`vendor.do_${step}`)}
              </Button>
            )
          )}
          <a href={telLink(o.ship.phone)} className={buttonVariants({ variant: 'outline' })}>
            📞 {t('vendor.callCustomer')}
          </a>
          {next.includes('rejected') && (
            <Button variant="ghost" onClick={() => setRejecting(true)}>
              {t('vendor.do_rejected')}
            </Button>
          )}
        </div>
      )}
      {rejecting && (
        <ReasonForm
          label={t('vendor.rejectWhy')}
          action={t('vendor.do_rejected')}
          busy={busy}
          onCancel={() => setRejecting(false)}
          onSubmit={(reason) => move({ status: 'rejected', reason })}
        />
      )}
    </Card>
  );
}

export default function VendorOrders() {
  const { t } = useI18n();
  const [group, setGroup] = useState<'open' | 'done'>('open');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`${group}-${page}`, (a) =>
    a.get<Paged<OrderView>>('/vendor/orders', { query: { group, page, pageSize: 20 } }),
  );
  // New orders appear by themselves while the page is open.
  useEffect(() => {
    const timer = setInterval(() => !document.hidden && void reload(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        {(['open', 'done'] as const).map((g) => (
          <Button
            key={g}
            size="sm"
            variant={g === group ? 'primary' : 'outline'}
            aria-pressed={g === group}
            onClick={() => {
              setGroup(g);
              setPage(1);
            }}
          >
            {t(`vendor.group_${g}`)}
          </Button>
        ))}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <p>{t('common.loading')}</p>}
      {data && !data.total && (
        <EmptyState icon="📭" title={t('vendor.noOrders')} text={t('vendor.noOrdersText')} />
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {data?.items.map((o) => (
          <OrderCard key={o.id} o={o} onChange={() => void reload()} />
        ))}
      </div>
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
