'use client';

import { formatINR, upiLink, type PartnerAccount } from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { useAction, useLoad } from '@/lib/use-load';
import { useI18n } from './i18n-provider';
import { LedgerLines } from './ledger-lines';
import { useSession } from './session-provider';
import { Button, buttonVariants } from './ui/button';
import { Card } from './ui/card';
import { Field } from './ui/field';
import { Input } from './ui/input';
import { Notice } from './ui/notice';

function UpiForm({
  base,
  value,
  onSaved,
}: {
  base: string;
  value: string | null;
  onSaved: (a: PartnerAccount) => void;
}) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [upiId, setUpiId] = useState(value ?? '');
  const [saved, setSaved] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    void run(async () => {
      onSaved(await api.put<PartnerAccount>(`${base}/account/upi`, { upiId }));
      setSaved(true);
    });
  };
  return (
    <form onSubmit={submit} className="flex flex-col items-start gap-2">
      <Field label={t('payouts.upi')} hint={t('payouts.upiHint')} className="w-full max-w-sm">
        <Input
          required
          inputMode="email"
          autoCapitalize="none"
          autoComplete="off"
          value={upiId}
          onChange={(e) => setUpiId(e.target.value)}
        />
      </Field>
      {error && <Notice kind="error">{error}</Notice>}
      {saved && <Notice kind="ok">{t('admin.saved')}</Notice>}
      <Button size="sm" variant="outline" disabled={busy}>
        {t('common.save')}
      </Button>
    </form>
  );
}

/** What a shop (base /vendor) or worker (base /provider) owes or is owed, and how to pay. */
export function PartnerAccountView({
  base,
  name,
}: {
  base: '/vendor' | '/provider';
  name: string;
}) {
  const { t } = useI18n();
  const [page, setPage] = useState(1);
  const {
    data: a,
    setData,
    error,
  } = useLoad(`${page}`, (api) => api.get<PartnerAccount>(`${base}/account`, { query: { page } }));
  if (!a) return error ? <Notice kind="error">{error}</Notice> : <p>{t('common.loading')}</p>;
  const owe = Math.max(0, -a.balancePaise);
  const key = owe ? 'youOwe' : a.balancePaise ? 'weOwe' : 'even';
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col items-start gap-2">
        <h2 className="text-text-muted">{t(`payouts.${key}`)}</h2>
        <p className="text-4xl font-extrabold">{formatINR(Math.abs(a.balancePaise))}</p>
        <p className="text-text-muted">{t(`payouts.${key}Text`)}</p>
        {!!owe &&
          (a.payTo ? (
            <>
              <a
                href={upiLink(a.payTo.upiId, a.payTo.name || 'NextZen Bazar', owe, name)}
                className={buttonVariants({ className: 'md:hidden' })}
              >
                {t('payouts.payNow')}
              </a>
              <p className="text-sm">{t('payouts.payTo', { upi: a.payTo.upiId })}</p>
            </>
          ) : (
            <p className="text-sm">{t('payouts.payCall')}</p>
          ))}
        {a.balancePaise > 0 && !a.upiId && <Notice kind="error">{t('payouts.noUpi')}</Notice>}
      </Card>
      <Card>
        <h2 className="mb-2 text-lg font-bold">{t('payouts.lines')}</h2>
        <LedgerLines a={a} onPage={setPage} />
      </Card>
      <Card>
        <UpiForm base={base} value={a.upiId} onSaved={setData} />
      </Card>
    </div>
  );
}
