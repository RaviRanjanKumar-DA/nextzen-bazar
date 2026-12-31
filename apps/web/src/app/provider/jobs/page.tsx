'use client';

import {
  formatINR,
  PROVIDER_NEXT,
  telLink,
  type BookingPage,
  type BookingView,
  type ProviderJobUpdate,
} from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { BookingChip, BookingItems, bookingReason, slotLabel } from '@/components/services/bits';
import { useSession } from '@/components/session-provider';
import { EmptyState } from '@/components/shop/bits';
import { Pager } from '@/components/shop/pager';
import { ReasonForm } from '@/components/shop/reason-form';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { cityName, parseRupees } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';

function ExtraForm({ b, onDone }: { b: BookingView; onDone: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, setError, run } = useAction();
  const [amount, setAmount] = useState(b.extraPaise ? String(b.extraPaise / 100) : '');
  const [note, setNote] = useState(b.extraNote ?? '');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const extraPaise = parseRupees(amount || '0');
    if (extraPaise === null) return setError(t('vendor.badPrice'));
    void run(() => api.put(`/provider/jobs/${b.id}/extra`, { extraPaise, extraNote: note })).then(
      (ok) => ok && onDone(),
    );
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-md bg-surface-alt p-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('provider.extraAmount')}>
          <Input
            autoFocus
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </Field>
        <Field label={t('provider.extraNote')}>
          <Input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
      <p className="text-sm text-text-muted">{t('provider.extraHint')}</p>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="flex gap-2">
        <Button size="sm" disabled={busy}>
          {t('provider.saveExtra')}
        </Button>
        <Button size="sm" type="button" variant="ghost" onClick={onDone}>
          {t('common.back')}
        </Button>
      </div>
    </form>
  );
}

function JobCard({ b, onChange }: { b: BookingView; onChange: () => void }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState<'back' | 'extra' | null>(null);
  const [code, setCode] = useState('');
  const next = PROVIDER_NEXT[b.status];
  const move = (u: ProviderJobUpdate) =>
    void run(() => api.post(`/provider/jobs/${b.id}/status`, u)).then((ok) => ok && onChange());
  const address = `${b.visit.address} ${b.visit.pincode}`;
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">
            {b.category.icon} {cityName(b.category, locale)}
          </h2>
          <p className="font-semibold">{slotLabel(b.slotStart, locale)}</p>
          <p className="text-sm text-text-muted">{b.number}</p>
        </div>
        <BookingChip t={t} status={b.status} />
      </div>
      <BookingItems t={t} b={b} locale={locale} />
      <p className="text-sm text-text-muted">
        {t('vendor.commission', { amount: formatINR(b.commissionPaise ?? 0) })}
      </p>
      <div>
        <p className="font-semibold">
          {b.visit.name} · {formatPhone(b.visit.phone)}
        </p>
        {b.visit.address && (
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`}
            target="_blank"
            rel="noreferrer"
            className="text-primary hover:underline"
          >
            📍 {address}
          </a>
        )}
        {b.note && <p className="mt-1 font-semibold">“{b.note}”</p>}
        {b.statusReason && <p className="mt-1 text-danger">{bookingReason(t, b.statusReason)}</p>}
        {b.rating && <p className="mt-1 text-success">{b.rating} ★</p>}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {next.includes('completed') && asking !== 'extra' && (
        <form
          className="flex gap-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            move({ status: 'completed', code });
          }}
        >
          <Input
            required
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            aria-label={t('provider.askCode')}
            placeholder={t('provider.askCode')}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          <Button disabled={busy} className="whitespace-nowrap">
            {t('provider.do_completed')}
          </Button>
        </form>
      )}
      {next.length > 0 && !asking && (
        <div className="flex flex-wrap gap-2">
          {(['on_the_way', 'in_progress'] as const).map(
            (s) =>
              next.includes(s) && (
                <Button key={s} disabled={busy} onClick={() => move({ status: s })}>
                  {t(`provider.do_${s}`)}
                </Button>
              ),
          )}
          <a href={telLink(b.visit.phone)} className={buttonVariants({ variant: 'outline' })}>
            📞 {t('vendor.callCustomer')}
          </a>
          {next.includes('completed') && (
            <Button variant="outline" onClick={() => setAsking('extra')}>
              {t('provider.addExtra')}
            </Button>
          )}
          {next.includes('requested') && (
            <Button variant="ghost" onClick={() => setAsking('back')}>
              {t('provider.giveBack')}
            </Button>
          )}
        </div>
      )}
      {asking === 'extra' && next.includes('completed') && (
        <ExtraForm
          b={b}
          onDone={() => {
            setAsking(null);
            onChange();
          }}
        />
      )}
      {asking === 'back' && (
        <ReasonForm
          label={t('provider.giveBackWhy')}
          action={t('provider.giveBack')}
          busy={busy}
          onCancel={() => setAsking(null)}
          onSubmit={(reason) => move({ status: 'requested', reason })}
        />
      )}
    </Card>
  );
}

export default function ProviderJobs() {
  const { t } = useI18n();
  const [group, setGroup] = useState<'open' | 'done'>('open');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`${group}-${page}`, (a) =>
    a.get<BookingPage>('/provider/jobs', { query: { group, page, pageSize: 20 } }),
  );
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
      {data && !data.total && <EmptyState icon="📭" title={t('provider.noJobs')} />}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {data?.items.map((b) => (
          <JobCard key={b.id} b={b} onChange={() => void reload()} />
        ))}
      </div>
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
