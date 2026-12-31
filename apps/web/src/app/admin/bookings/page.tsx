'use client';

import {
  formatINR,
  OPEN_BOOKING,
  telLink,
  type AdminBookingUpdate,
  type BookingPage,
  type BookingView,
} from '@nextzen/shared';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { BookingChip, bookingReason, slotLabel } from '@/components/services/bits';
import { useSession } from '@/components/session-provider';
import { Pager } from '@/components/shop/pager';
import { ReasonForm } from '@/components/shop/reason-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { controlClass, Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { cityName } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';

type FreeWorker = {
  id: string;
  name: string;
  phone: string;
  isOnline: boolean;
  rating: number | null;
};

function AssignForm({
  id,
  busy,
  onPick,
  onCancel,
}: {
  id: string;
  busy: boolean;
  onPick: (providerId: string) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const { data, error } = useLoad(id, (a) =>
    a.get<FreeWorker[]>(`/admin/services/bookings/${id}/workers`),
  );
  const [worker, setWorker] = useState('');
  return (
    <div className="flex flex-wrap items-end gap-2">
      {error && <Notice kind="error">{error}</Notice>}
      {data?.length === 0 && <p>{t('adminServices.noneFree')}</p>}
      {!!data?.length && (
        <>
          <Field label={t('adminServices.pick')} className="min-w-60 flex-1">
            <select
              value={worker}
              onChange={(e) => setWorker(e.target.value)}
              className={controlClass}
            >
              <option value="">{t('vendor.choose')}</option>
              {data.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} · {formatPhone(w.phone)}
                  {w.rating ? ` · ${w.rating} ★` : ''}
                  {w.isOnline ? '' : ` (${t('adminServices.offline')})`}
                </option>
              ))}
            </select>
          </Field>
          <Button disabled={busy || !worker} onClick={() => onPick(worker)}>
            {t('admin.save')}
          </Button>
        </>
      )}
      <Button variant="ghost" onClick={onCancel}>
        {t('common.back')}
      </Button>
    </div>
  );
}

function Row({ b, onChange }: { b: BookingView; onChange: () => void }) {
  const { t, locale } = useI18n();
  const { api, permissions } = useSession();
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState<'assigned' | 'cancelled' | 'completed' | null>(null);
  const canAct = permissions.includes('orders.manage.all') && OPEN_BOOKING.includes(b.status);
  const send = (u: AdminBookingUpdate) =>
    void run(() => api.post(`/admin/services/bookings/${b.id}/status`, u)).then((ok) => {
      if (!ok) return;
      setAsking(null);
      onChange();
    });
  const phone = (p: string) => (
    <a href={telLink(p)} className="text-primary hover:underline">
      {formatPhone(p)}
    </a>
  );
  return (
    <Card className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <b>{b.number}</b> {b.category.icon} {cityName(b.category, locale)}
          <span className="block font-semibold">{slotLabel(b.slotStart, locale)}</span>
        </span>
        <BookingChip t={t} status={b.status} />
      </div>
      <p className="text-sm">
        {b.items.map((i) => `${i.qty} × ${cityName(i, locale)}`).join(', ')}
        {b.extraPaise > 0 &&
          ` + ${t('bookings.extra', { note: b.extraNote ?? '' })} ${formatINR(b.extraPaise)}`}
      </p>
      <p className="text-sm">
        <b>{formatINR(b.totalPaise)}</b> · {t(`orders.pay_${b.paymentStatus}`)} ·{' '}
        {t('vendor.commission', { amount: formatINR(b.commissionPaise ?? 0) })}
      </p>
      <p className="text-sm text-text-muted">
        {t('shop.customer')}: {b.visit.name} {phone(b.visit.phone)}, {b.visit.address}{' '}
        {b.visit.pincode}
        {b.worker && (
          <>
            <br />
            {t('bookings.yourWorker')}: {b.worker.name} {b.worker.phone && phone(b.worker.phone)}
          </>
        )}
      </p>
      {b.statusReason && <p className="text-sm text-danger">{bookingReason(t, b.statusReason)}</p>}
      {error && <Notice kind="error">{error}</Notice>}
      {canAct && !asking && (
        <div className="flex flex-wrap gap-2">
          {b.status !== 'in_progress' && (
            <Button
              size="sm"
              variant={b.worker ? 'outline' : 'primary'}
              onClick={() => setAsking('assigned')}
            >
              {b.worker ? t('adminServices.change') : t('adminServices.assign')}
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => setAsking('cancelled')}>
            {t('adminServices.cancel')}
          </Button>
          {b.worker && (
            <Button size="sm" variant="outline" onClick={() => setAsking('completed')}>
              {t('adminServices.complete')}
            </Button>
          )}
        </div>
      )}
      {canAct && asking === 'assigned' && (
        <AssignForm
          id={b.id}
          busy={busy}
          onCancel={() => setAsking(null)}
          onPick={(providerId) => send({ status: 'assigned', providerId })}
        />
      )}
      {canAct && (asking === 'cancelled' || asking === 'completed') && (
        <ReasonForm
          label={t('adminShop.reason')}
          action={t(asking === 'cancelled' ? 'adminServices.cancel' : 'adminServices.complete')}
          busy={busy}
          onCancel={() => setAsking(null)}
          onSubmit={(reason) => send({ status: asking, reason })}
        />
      )}
    </Card>
  );
}

const FILTERS = ['requested', 'open', 'done', 'all'] as const;

export default function AdminBookings() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('requested');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`${filter}-${q}-${page}`, (a) =>
    a.get<BookingPage>('/admin/services/bookings', {
      query: {
        ...(filter === 'requested' ? { group: 'open', status: filter } : { group: filter }),
        q: q || undefined,
        page,
      },
    }),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <Button
            key={f}
            size="sm"
            aria-pressed={f === filter}
            variant={f === filter ? 'primary' : 'outline'}
            onClick={() => {
              setFilter(f);
              setPage(1);
            }}
          >
            {f === 'requested'
              ? t('bookings.requested')
              : f === 'all'
                ? t('shop.all')
                : t(`vendor.group_${f}`)}
          </Button>
        ))}
        <Input
          type="search"
          className="min-h-9 max-w-xs"
          aria-label={t('adminServices.search')}
          placeholder={t('adminServices.search')}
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
        {data?.items.map((b) => (
          <Row key={b.id} b={b} onChange={() => void reload()} />
        ))}
      </div>
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
