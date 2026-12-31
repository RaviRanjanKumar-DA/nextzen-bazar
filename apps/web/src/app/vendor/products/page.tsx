'use client';

import { formatINR, type Paged, type VendorProduct } from '@nextzen/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { EmptyState, ProductImage } from '@/components/shop/bits';
import { Pager } from '@/components/shop/pager';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { useLoad } from '@/lib/use-load';

export default function VendorProducts() {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(`${q}-${page}`, (a) =>
    a.get<Paged<VendorProduct>>('/vendor/products', { query: { q: q || undefined, page } }),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2">
        <Input
          type="search"
          aria-label={t('common.search')}
          placeholder={t('common.search')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <Link href="/vendor/products/new" className={`${buttonVariants({})} whitespace-nowrap`}>
          + {t('vendor.addProduct')}
        </Link>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {data && !data.total && (
        <EmptyState icon="📦" title={q ? t('admin.noResults') : t('vendor.firstProduct')} />
      )}
      <ul className="grid gap-3 lg:grid-cols-2">
        {data?.items.map((p) => {
          const stock = p.variants.reduce((n, v) => n + v.stock, 0);
          return (
            <li key={p.id}>
              <Link
                href={`/vendor/products/${p.id}`}
                className="flex gap-3 rounded-lg border border-border bg-surface p-3 hover:shadow-md"
              >
                <ProductImage
                  id={p.imageIds[0] ?? null}
                  icon={p.icon}
                  alt=""
                  className="size-20 shrink-0"
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">{p.name}</span>
                  <span className="text-sm text-text-muted">
                    {p.variants.map((v) => `${v.label} ${formatINR(v.pricePaise)}`).join(' · ')}
                  </span>
                  <span className="mt-auto flex justify-between text-sm">
                    <span className={stock ? 'text-text-muted' : 'font-semibold text-danger'}>
                      {t('vendor.stockSold', { stock, sold: p.soldCount })}
                    </span>
                    <span
                      className={
                        p.status === 'active'
                          ? 'font-semibold text-success'
                          : 'font-semibold text-warning'
                      }
                    >
                      {t(`vendor.status_${p.status}`)}
                    </span>
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
