'use client';

import {
  formatINR,
  telLink,
  upiLink,
  type AccountSettings,
  type LedgerEntryInput,
  type Paged,
  type PartnerAccount,
  type PartnerBalance,
  type PartnerType,
} from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { GroupTabs } from '@/components/group-tabs';
import { useI18n } from '@/components/i18n-provider';
import { LedgerLines } from '@/components/ledger-lines';
import { useSession } from '@/components/session-provider';
import { Pager } from '@/components/shop/pager';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { controlClass, Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { parseRupees } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';
import { cn } from '@/lib/utils';

const KINDS = ['received', 'paid_out', 'adjustment'] as const;

function EntryForm({ url, onSaved }: { url: string; onSaved: (a: PartnerAccount) => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, setError, run } = useAction();
  const [kind, setKind] = useState<(typeof KINDS)[number]>('received');
  // One id until it is saved: a second tap or a retry never books the money twice.
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const adjust = kind === 'adjustment';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const minus = adjust && /^\s*[-−]/.test(amount);
    const paise = parseRupees(minus ? amount.replace(/[-−]/, '') : amount);
    if (!paise) return setError(t('vendor.badPrice'));
    const body: LedgerEntryInput = adjust
      ? { requestId, kind, amountPaise: minus ? -paise : paise, note }
      : { requestId, kind, amountPaise: paise, reference, note };
    void run(async () => {
      onSaved(await api.post<PartnerAccount>(`${url}/entries`, body));
      setRequestId(crypto.randomUUID());
      setAmount('');
      setReference('');
      setNote('');
    });
  };
  return (
    <form onSubmit={submit} className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <Field label={t('adminOffers.addEntry')}>
        <select
          className={controlClass}
          value={kind}
          onChange={(e) => setKind(e.target.value as typeof kind)}
        >
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`adminOffers.${k}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label={t('adminOffers.amount')}
        hint={adjust ? t('adminOffers.adjustHint') : undefined}
      >
        <Input required value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      {!adjust && (
        <Field label={t('adminOffers.reference')}>
          <Input
            required
            minLength={3}
            maxLength={60}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
        </Field>
      )}
      <Field label={t('adminOffers.note')}>
        <Input
          required={adjust}
          minLength={adjust ? 3 : undefined}
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <div className="flex items-center gap-3 sm:col-span-full">
        <Button size="sm" disabled={busy}>
          {t('admin.save')}
        </Button>
        {error && <Notice kind="error">{error}</Notice>}
      </div>
    </form>
  );
}

function Open({ p, onChange }: { p: PartnerBalance; onChange: () => void }) {
  const [page, setPage] = useState(1);
  const url = `/admin/accounts/${p.type}/${p.id}`;
  const { data, setData, error } = useLoad(`${page}`, (a) =>
    a.get<PartnerAccount>(url, { query: { page } }),
  );
  return (
    <div className="mt-3 flex flex-col gap-4 border-t border-border pt-3">
      {error && <Notice kind="error">{error}</Notice>}
      <EntryForm
        url={url}
        onSaved={(a) => {
          setPage(1);
          setData(a);
          onChange();
        }}
      />
      {data && <LedgerLines staff a={data} onPage={setPage} />}
    </div>
  );
}

function Row({ p, onChange }: { p: PartnerBalance; onChange: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const b = p.balancePaise;
  const amount = formatINR(Math.abs(b));
  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          <b>{p.name}</b> · {p.city}
          <span className="block text-sm text-text-muted">
            <a href={telLink(p.phone)} className="text-primary hover:underline">
              {formatPhone(p.phone)}
            </a>{' '}
            ·{' '}
            {p.upiId ? (
              <a
                href={upiLink(p.upiId, p.name, Math.max(0, b), 'NextZen Bazar')}
                className="text-primary hover:underline"
              >
                {p.upiId}
              </a>
            ) : (
              t('adminOffers.noUpi')
            )}
          </span>
        </span>
        <span className="flex items-center gap-3">
          <b className={cn(b < 0 && 'text-danger', b > 0 && 'text-info')}>
            {b < 0
              ? t('adminOffers.owesUs', { amount })
              : b > 0
                ? t('adminOffers.weOwe', { amount })
                : t('adminOffers.settled')}
          </b>
          <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}>
            {t(open ? 'common.back' : 'payouts.lines')}
          </Button>
        </span>
      </div>
      {open && <Open p={p} onChange={onChange} />}
    </Card>
  );
}

function OurUpi() {
  const { t } = useI18n();
  const { api, permissions } = useSession();
  const { data, setData } = useLoad('settings', (a) =>
    a.get<AccountSettings>('/admin/accounts/settings'),
  );
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  if (!data || !permissions.includes('settings.manage')) return null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    void run(async () => {
      setData(await api.put<AccountSettings>('/admin/accounts/settings', data));
      setSaved(true);
    });
  };
  return (
    <Card>
      <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Field label={t('adminOffers.ourUpi')}>
          <Input value={data.upiId} onChange={(e) => setData({ ...data, upiId: e.target.value })} />
        </Field>
        <Field label={t('adminOffers.ourName')}>
          <Input
            maxLength={60}
            value={data.upiName}
            onChange={(e) => setData({ ...data, upiName: e.target.value })}
          />
        </Field>
        <Button disabled={busy}>{t('admin.save')}</Button>
      </form>
      {error && <Notice kind="error">{error}</Notice>}
      {saved && <Notice kind="ok">{t('admin.saved')}</Notice>}
    </Card>
  );
}

export default function AdminAccounts() {
  const { t } = useI18n();
  const [type, setType] = useState<PartnerType>('vendor');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`${type}-${q}-${page}`, (a) =>
    a.get<Paged<PartnerBalance>>('/admin/accounts', { query: { type, q: q || undefined, page } }),
  );
  return (
    <div className="flex flex-col gap-4">
      <OurUpi />
      <div className="flex flex-wrap gap-2">
        <GroupTabs
          options={[
            ['vendor', t('adminOffers.shops')],
            ['provider', t('adminOffers.workers')],
          ]}
          value={type}
          onChange={(v) => {
            setType(v);
            setPage(1);
          }}
        />
        <Input
          type="search"
          className="min-h-9 max-w-xs"
          aria-label={t('adminOffers.search')}
          placeholder={t('adminOffers.search')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {data && !data.total && <p className="text-text-muted">{t('admin.noResults')}</p>}
      {data?.items.map((p) => (
        <Row key={p.id} p={p} onChange={() => void reload()} />
      ))}
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
