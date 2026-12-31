'use client';

import {
  formatDateTimeIST,
  formatINR,
  OPEN_ORDER,
  telLink,
  type OrderView,
  type Paged,
} from '@nextzen/shared';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { StatusChip } from '@/components/shop/bits';
import { Pager } from '@/components/shop/pager';
import { ReasonForm } from '@/components/shop/reason-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { useAction, useLoad } from '@/lib/use-load';

function Row({ o, onChange }: { o: OrderView; onChange: () => void }) {
  const { t, locale } = useI18n();
  const { api, permissions } = useSession();
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState<'cancelled' | 'delivered' | null>(null);
  const canAct = permissions.includes('orders.manage.all') && OPEN_ORDER.includes(o.status);
  const phone = (p: string) => (
    <a href={telLink(p)} className="text-primary hover:underline">
      {formatPhone(p)}
    </a>
  );
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <b>{o.number}</b>{' '}
          <span className="text-sm text-text-muted">{formatDateTimeIST(o.createdAt, locale)}</span>
        </span>
        <StatusChip t={t} status={o.status} />
      </div>
      <p className="text-sm">
        {o.items.map((i) => `${i.qty} × ${i.name} (${i.variantLabel})`).join(', ')}
      </p>
      <p className="text-sm">
        <b>{formatINR(o.totalPaise)}</b> ·{' '}
        {t(o.paymentMethod === 'online' ? 'pay.online' : 'checkout.cod')} ·{' '}
        {t(`orders.pay_${o.paymentStatus}`)} ·{' '}
        {t('vendor.commission', { amount: formatINR(o.commissionPaise ?? 0) })}
      </p>
      <p className="text-sm text-text-muted">
        {t('adminShop.shop')}: {o.shopName} {o.shopPhone && phone(o.shopPhone)}
        <br />
        {t('shop.customer')}: {o.ship.name} {phone(o.ship.phone)}, {o.ship.address} {o.ship.pincode}
      </p>
      {o.statusReason && (
        <p className="text-sm text-danger">
          {o.statusReason === 'not_paid' ? t('pay.notPaid') : o.statusReason}
        </p>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {canAct &&
        (asking ? (
          <ReasonForm
            label={t('adminShop.reason')}
            action={t(`adminShop.order_${asking}`)}
            busy={busy}
            onCancel={() => setAsking(null)}
            onSubmit={(reason) =>
              void run(() =>
                api.post(`/admin/shop/orders/${o.id}/status`, { status: asking, reason }),
              ).then((ok) => ok && onChange())
            }
          />
        ) : (
          <div className="flex gap-2">
            {(['cancelled', 'delivered'] as const).map((s) => (
              <Button key={s} size="sm" variant="outline" onClick={() => setAsking(s)}>
                {t(`adminShop.order_${s}`)}
              </Button>
            ))}
          </div>
        ))}
    </Card>
  );
}

export default function AdminOrders() {
  const { t } = useI18n();
  const [group, setGroup] = useState<'open' | 'done' | 'all'>('open');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`${group}-${q}-${page}`, (a) =>
    a.get<Paged<OrderView>>('/admin/shop/orders', { query: { group, q: q || undefined, page } }),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {(['open', 'done', 'all'] as const).map((g) => (
          <Button
            key={g}
            size="sm"
            aria-pressed={g === group}
            variant={g === group ? 'primary' : 'outline'}
            onClick={() => {
              setGroup(g);
              setPage(1);
            }}
          >
            {g === 'all' ? t('shop.all') : t(`vendor.group_${g}`)}
          </Button>
        ))}
        <Input
          type="search"
          className="min-h-9 max-w-xs"
          aria-label={t('adminShop.searchOrders')}
          placeholder={t('adminShop.searchOrders')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {data && !data.total && <p className="text-text-muted">{t('admin.noResults')}</p>}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {data?.items.map((o) => (
          <Row key={o.id} o={o} onChange={() => void reload()} />
        ))}
      </div>
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
