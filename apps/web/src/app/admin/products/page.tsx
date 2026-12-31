'use client';

import { formatINR, type Paged, type VendorProduct } from '@nextzen/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { ProductImage } from '@/components/shop/bits';
import { Pager } from '@/components/shop/pager';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { useAction, useLoad } from '@/lib/use-load';

export default function AdminProducts() {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const list = useLoad(`${q}-${page}`, (a) =>
    a.get<Paged<VendorProduct>>('/admin/shop/products', { query: { q: q || undefined, page } }),
  );
  return (
    <div className="flex flex-col gap-4">
      <Input
        type="search"
        className="max-w-md"
        aria-label={t('common.search')}
        placeholder={t('common.search')}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPage(1);
        }}
      />
      {(error || list.error) && <Notice kind="error">{error || list.error}</Notice>}
      {list.data && !list.data.total && <p className="text-text-muted">{t('admin.noResults')}</p>}
      <Card className="divide-y divide-border p-0">
        {list.data?.items.map((p) => {
          const blocked = p.status === 'blocked';
          return (
            <div key={p.id} className="flex items-center gap-3 p-3">
              <ProductImage
                id={p.imageIds[0] ?? null}
                icon={p.icon}
                alt=""
                className="size-14 shrink-0 text-sm"
              />
              <div className="min-w-0 flex-1">
                {p.status === 'active' ? (
                  <Link href={`/shop/p/${p.slug}`} className="font-semibold hover:underline">
                    {p.name}
                  </Link>
                ) : (
                  <span className="font-semibold">{p.name}</span>
                )}
                <p className="text-sm text-text-muted">
                  {p.shopName} · {formatINR(p.variants[0]?.pricePaise ?? 0)} ·{' '}
                  {t(`vendor.status_${p.status}`)}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    api.put(`/admin/shop/products/${p.id}/blocked`, { blocked: !blocked }),
                  ).then(() => list.reload())
                }
              >
                {blocked ? t('adminShop.unblock') : t('adminShop.block')}
              </Button>
            </div>
          );
        })}
      </Card>
      {list.data && <Pager {...list.data} onPage={setPage} />}
    </div>
  );
}
