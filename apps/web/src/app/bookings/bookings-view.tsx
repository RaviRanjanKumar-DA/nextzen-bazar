'use client';

import { formatINR, type BookingPage } from '@nextzen/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { MyTabs } from '@/components/my-tabs';
import { BookingChip, slotLabel } from '@/components/services/bits';
import { EmptyState } from '@/components/shop/bits';
import { Pager } from '@/components/shop/pager';
import { buttonVariants } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { cityName } from '@/lib/shop-utils';
import { useLoad, useLoggedIn } from '@/lib/use-load';

export function BookingsView() {
  const { t, locale } = useI18n();
  useLoggedIn();
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(`bookings-${page}`, (a) =>
    a.get<BookingPage>('/bookings', { query: { page, pageSize: 10 } }),
  );
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="sr-only">{t('bookings.title')}</h1>
      <MyTabs />
      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <p className="text-text-muted">{t('common.loading')}</p>}
      {data && !data.total && (
        <EmptyState icon="🛠️" title={t('bookings.none')}>
          <Link href="/services" className={buttonVariants({})}>
            {t('services.book')}
          </Link>
        </EmptyState>
      )}
      {data?.items.map((b) => (
        <Link
          key={b.id}
          href={`/bookings/${b.id}`}
          className="flex items-center gap-4 rounded-lg border border-border bg-surface p-4 hover:shadow-md"
        >
          <span aria-hidden className="text-3xl">
            {b.category.icon}
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold">{cityName(b.category, locale)}</span>
              <BookingChip t={t} status={b.status} />
            </span>
            <span className="block text-sm">{slotLabel(b.slotStart, locale)}</span>
            <span className="flex justify-between gap-3 text-sm text-text-muted">
              <span className="truncate">{b.items.map((i) => cityName(i, locale)).join(', ')}</span>
              <b className="text-text">{formatINR(b.totalPaise)}</b>
            </span>
          </span>
        </Link>
      ))}
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
