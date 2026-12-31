'use client';

import {
  formatDateIST,
  telLink,
  type Paged,
  type VendorDecision,
  type VendorStatus,
  type VendorView,
} from '@nextzen/shared';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Pager } from '@/components/shop/pager';
import { ReasonForm } from '@/components/shop/reason-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { cityName } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';

const STATUSES = ['pending', 'approved', 'suspended', 'rejected'] as const;

function VendorCard({ v, onChange }: { v: VendorView; onChange: () => void }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState<'rejected' | 'suspended' | null>(null);
  const decide = (d: VendorDecision) =>
    void run(() => api.post(`/admin/shop/vendors/${v.id}/status`, d)).then(
      (ok) => ok && onChange(),
    );
  const facts: [string, string | null][] = [
    [t('vendor.owner'), v.ownerName],
    [
      t('vendor.address'),
      `${v.addressLine}, ${cityName({ nameEn: v.cityNameEn, nameHi: v.cityNameHi }, locale)} ${v.pincode}`,
    ],
    ['GSTIN', v.gstin],
    ['FSSAI', v.fssai],
  ];
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-bold">{v.shopName}</h2>
        <p className="text-sm text-text-muted">
          <a href={telLink(v.phone)} className="text-primary hover:underline">
            {formatPhone(v.phone)}
          </a>{' '}
          · {formatDateIST(v.createdAt, locale)}
        </p>
        {v.description && <p className="mt-1">{v.description}</p>}
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {facts.map(([k, val]) => (
          <div key={k} className="contents">
            <dt className="text-text-muted">{k}</dt>
            <dd>{val ?? '—'}</dd>
          </div>
        ))}
      </dl>
      {v.statusReason && <p className="text-sm text-danger">{v.statusReason}</p>}
      {error && <Notice kind="error">{error}</Notice>}
      {asking ? (
        <ReasonForm
          label={t('adminShop.reason')}
          action={t(`adminShop.do_${asking}`)}
          busy={busy}
          onCancel={() => setAsking(null)}
          onSubmit={(reason) => decide({ status: asking, reason })}
        />
      ) : (
        <div className="flex gap-2">
          {v.status !== 'approved' && (
            <Button size="sm" disabled={busy} onClick={() => decide({ status: 'approved' })}>
              {t('adminShop.do_approved')}
            </Button>
          )}
          {v.status === 'pending' && (
            <Button size="sm" variant="outline" onClick={() => setAsking('rejected')}>
              {t('adminShop.do_rejected')}
            </Button>
          )}
          {v.status === 'approved' && (
            <Button size="sm" variant="outline" onClick={() => setAsking('suspended')}>
              {t('adminShop.do_suspended')}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

export default function AdminVendors() {
  const { t } = useI18n();
  const [status, setStatus] = useState<VendorStatus>('pending');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`${status}-${q}-${page}`, (a) =>
    a.get<Paged<VendorView>>('/admin/shop/vendors', { query: { status, q: q || undefined, page } }),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {STATUSES.map((s) => (
          <Button
            key={s}
            size="sm"
            aria-pressed={s === status}
            variant={s === status ? 'primary' : 'outline'}
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
          >
            {t(`adminShop.vendor_${s}`)}
          </Button>
        ))}
        <Input
          type="search"
          className="min-h-9 max-w-xs"
          aria-label={t('common.search')}
          placeholder={t('common.search')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {data && !data.total && <p className="text-text-muted">{t('admin.noResults')}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {data?.items.map((v) => (
          <VendorCard key={v.id} v={v} onChange={() => void reload()} />
        ))}
      </div>
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
