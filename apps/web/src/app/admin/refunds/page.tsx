'use client';

import {
  formatDateTimeIST,
  formatINR,
  telLink,
  type AdminRefund,
  type Paged,
  type PaymentSetup,
} from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { GroupTabs } from '@/components/group-tabs';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Pager } from '@/components/shop/pager';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { useAction, useLoad } from '@/lib/use-load';

function Row({ r, onChange }: { r: AdminRefund; onChange: () => void }) {
  const { t, locale } = useI18n();
  const { api, permissions } = useSession();
  const { busy, error, run } = useAction();
  const [reference, setReference] = useState('');
  const send = (what: 'retry' | 'done', body: object) =>
    void run(() => api.post(`/admin/payments/refunds/${r.id}/${what}`, body)).then(
      (ok) => ok && onChange(),
    );
  return (
    <Card className="flex flex-col gap-2">
      <p className="flex flex-wrap justify-between gap-2">
        <span>
          <b>{r.orderNumber}</b> · <b>{formatINR(r.amountPaise)}</b>
        </span>
        <span className={r.status === 'failed' ? 'font-semibold text-danger' : 'font-semibold'}>
          {t(`adminPay.${r.status}`)}
        </span>
      </p>
      <p className="text-sm text-text-muted">
        {formatDateTimeIST(r.doneAt ?? r.createdAt, locale)} · {r.customer.name}{' '}
        <a href={telLink(r.customer.phone)} className="text-primary hover:underline">
          {formatPhone(r.customer.phone)}
        </a>
      </p>
      {r.paymentId && (
        <p className="text-sm break-all text-text-muted">
          {t('adminPay.paymentId')}: {r.paymentId}
        </p>
      )}
      {r.reference && (
        <p className="text-sm">
          {t('adminPay.reference')}: {r.reference}
        </p>
      )}
      {r.error && r.status !== 'done' && <p className="text-sm text-danger">{r.error}</p>}
      {error && <Notice kind="error">{error}</Notice>}
      {r.status === 'failed' && permissions.includes('payouts.manage') && (
        <>
          <Button
            size="sm"
            className="self-start"
            disabled={busy}
            onClick={() => send('retry', {})}
          >
            {t('adminPay.retry')}
          </Button>
          <form
            className="flex flex-wrap items-end gap-2 border-t border-border pt-2"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              send('done', { reference });
            }}
          >
            <Field label={t('adminPay.reference')} hint={t('adminPay.byHandHint')}>
              <Input
                required
                minLength={3}
                maxLength={60}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            </Field>
            <Button size="sm" variant="outline" disabled={busy}>
              {t('adminPay.byHand')}
            </Button>
          </form>
        </>
      )}
    </Card>
  );
}

export default function AdminRefunds() {
  const { t } = useI18n();
  const [group, setGroup] = useState<'open' | 'all'>('open');
  const [page, setPage] = useState(1);
  const setup = useLoad('pay-setup', (a) => a.get<PaymentSetup>('/admin/payments/setup'));
  const { data, error, reload } = useLoad(`${group}-${page}`, (a) =>
    a.get<Paged<AdminRefund>>('/admin/payments/refunds', { query: { group, page } }),
  );
  return (
    <div className="flex flex-col gap-4">
      {setup.data && (
        <Card>
          <h2 className="font-bold">{t('adminPay.setup')}</h2>
          <p>{t(`adminPay.mode_${setup.data.mode}`)}</p>
          {setup.data.mode !== 'off' && !setup.data.webhook && (
            <p className="text-danger">{t('adminPay.noWebhook')}</p>
          )}
        </Card>
      )}
      <GroupTabs
        options={[
          ['open', t('vendor.group_open')],
          ['all', t('shop.all')],
        ]}
        value={group}
        onChange={(g) => {
          setGroup(g);
          setPage(1);
        }}
      />
      {error && <Notice kind="error">{error}</Notice>}
      {data && !data.total && <p className="text-text-muted">{t('adminPay.none')}</p>}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {data?.items.map((r) => (
          <Row key={r.id} r={r} onChange={() => void reload()} />
        ))}
      </div>
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
