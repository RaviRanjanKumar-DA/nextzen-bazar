'use client';

import { formatDateTimeIST, formatINR, type OrderView, type Paged } from '@nextzen/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { MyTabs } from '@/components/my-tabs';
import { EmptyState, ProductImage, StatusChip } from '@/components/shop/bits';
import { Pager } from '@/components/shop/pager';
import { buttonVariants } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { useLoad, useLoggedIn } from '@/lib/use-load';

export function OrdersView() {
  const { t, locale } = useI18n();
  useLoggedIn();
  const [page, setPage] = useState(1);
  const [fresh, setFresh] = useState(false);
  useEffect(() => setFresh(new URLSearchParams(location.search).has('new')), []);
  const { data, error } = useLoad(`orders-${page}`, (a) =>
    a.get<Paged<OrderView>>('/orders', { query: { page, pageSize: 10 } }),
  );
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="sr-only">{t('nav.orders')}</h1>
      <MyTabs />
      {fresh && <Notice kind="ok">{t('orders.thanks')}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <p className="text-text-muted">{t('common.loading')}</p>}
      {data && !data.total && (
        <EmptyState icon="📦" title={t('orders.none')}>
          <Link href="/shop" className={buttonVariants({})}>
            {t('home.startShopping')}
          </Link>
        </EmptyState>
      )}
      {data?.items.map((o) => (
        <Link
          key={o.id}
          href={`/orders/${o.id}`}
          className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-4 hover:shadow-md"
        >
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-bold">{o.shopName}</span>
              <span className="block text-sm text-text-muted">
                {o.number} · {formatDateTimeIST(o.createdAt, locale)}
              </span>
            </span>
            <StatusChip t={t} status={o.status} />
          </span>
          <span className="flex items-center gap-2">
            {o.items.slice(0, 4).map((i) => (
              <ProductImage
                key={i.id}
                id={i.imageId}
                icon="🛍️"
                alt=""
                className="size-12 text-xs"
              />
            ))}
            <span className="min-w-0 flex-1 truncate text-sm text-text-muted">
              {o.items.map((i) => i.name).join(', ')}
            </span>
            <span className="font-bold">{formatINR(o.totalPaise)}</span>
          </span>
        </Link>
      ))}
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
