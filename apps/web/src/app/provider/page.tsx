'use client';

import { formatINR, type BookingView, type ProviderStats } from '@nextzen/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { BookingItems, slotLabel } from '@/components/services/bits';
import { useSession } from '@/components/session-provider';
import { EmptyState } from '@/components/shop/bits';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { duration } from '@/lib/service-utils';
import { cityName } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';
import { useProvider } from './provider-shell';

const REFRESH_MS = 15_000;

function NewJob({ b, onLost }: { b: BookingView; onLost: () => void }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const router = useRouter();
  const { busy, error, run } = useAction();
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h2 className="text-lg font-bold">
          {b.category.icon} {cityName(b.category, locale)}
        </h2>
        <p className="font-semibold">{slotLabel(b.slotStart, locale)}</p>
        <p className="text-sm text-text-muted">
          {b.visit.name} · {t('provider.area', { pincode: b.visit.pincode })} ·{' '}
          {t('services.minutes', { time: duration(t, b.minutes) })}
        </p>
      </div>
      <BookingItems t={t} b={b} locale={locale} />
      <p className="text-sm text-text-muted">
        {t('vendor.commission', { amount: formatINR(b.commissionPaise ?? 0) })}
      </p>
      {b.note && <p className="font-semibold">“{b.note}”</p>}
      {error && <Notice kind="error">{error}</Notice>}
      <Button
        disabled={busy}
        onClick={() =>
          void run(() => api.post(`/provider/jobs/${b.id}/accept`, {})).then((ok) =>
            ok ? router.push('/provider/jobs') : setTimeout(onLost, 2500),
          )
        }
      >
        {t('provider.accept')}
      </Button>
    </Card>
  );
}

export default function ProviderHome() {
  const { t } = useI18n();
  const { provider } = useProvider();
  const stats = useLoad(`stats-${provider.isOnline}`, (a) =>
    a.get<ProviderStats>('/provider/stats'),
  );
  const jobs = useLoad(`new-${provider.isOnline}`, (a) =>
    a.get<BookingView[]>('/provider/jobs/new'),
  );
  // New jobs appear by themselves while the page is open.
  const { reload } = jobs;
  useEffect(() => {
    const timer = setInterval(() => !document.hidden && void reload(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [reload]);
  const s = stats.data;
  const tiles: [string, string | number][] = s
    ? [
        [t('provider.upcoming'), s.upcoming],
        [t('provider.doneToday'), s.doneToday],
        [t('provider.earnedToday'), formatINR(s.earnedTodayPaise)],
        [t('provider.earned30'), formatINR(s.earned30dPaise)],
      ]
    : [];
  const error = jobs.error || stats.error;
  return (
    <div className="flex flex-col gap-6">
      {error && <Notice kind="error">{error}</Notice>}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map(([label, value]) => (
          <Card key={label} className="p-4">
            <dt className="text-sm text-text-muted">{label}</dt>
            <dd className="text-2xl font-bold">{value}</dd>
          </Card>
        ))}
      </dl>
      {s && s.commission30dPaise > 0 && (
        <p className="-mt-3 text-sm text-text-muted">
          {t('provider.commission30')}: {formatINR(s.commission30dPaise)}
        </p>
      )}
      {!jobs.data && !error && <p>{t('common.loading')}</p>}
      {jobs.data?.length === 0 && (
        <EmptyState
          icon="📭"
          title={t('provider.none')}
          text={provider.isOnline ? t('provider.noneText') : t('provider.offlineText')}
        >
          {!!s?.upcoming && (
            <Link href="/provider/jobs" className="font-semibold text-primary hover:underline">
              {t('provider.jobs')} →
            </Link>
          )}
        </EmptyState>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {jobs.data?.map((b) => (
          <NewJob key={b.id} b={b} onLost={() => void reload()} />
        ))}
      </div>
    </div>
  );
}
