'use client';

import { formatINR, type VendorStats } from '@nextzen/shared';
import Link from 'next/link';
import { useI18n } from '@/components/i18n-provider';
import { EmptyState } from '@/components/shop/bits';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { useLoad } from '@/lib/use-load';
import { cn } from '@/lib/utils';

export default function VendorDashboard() {
  const { t } = useI18n();
  const { data: s, error } = useLoad('stats', (a) => a.get<VendorStats>('/vendor/stats'));
  if (!s) return error ? <Notice kind="error">{error}</Notice> : <p>{t('common.loading')}</p>;
  if (!s.products && !s.toAccept && !s.inProgress && !s.sales30dPaise)
    return (
      <EmptyState icon="📦" title={t('vendor.firstProduct')} text={t('vendor.firstProductText')}>
        <Link href="/vendor/products/new" className={buttonVariants({})}>
          {t('vendor.addProduct')}
        </Link>
      </EmptyState>
    );
  const tiles: [string, string | number, string?][] = [
    [t('vendor.toAccept'), s.toAccept, '/vendor/orders'],
    [t('vendor.inProgress'), s.inProgress, '/vendor/orders'],
    [t('vendor.deliveredToday'), s.deliveredToday],
    [t('vendor.salesToday'), formatINR(s.salesTodayPaise)],
    [t('vendor.sales30'), formatINR(s.sales30dPaise)],
    [t('vendor.commission30'), formatINR(s.commission30dPaise)],
  ];
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {tiles.map(([label, value, href]) => {
          const body = (
            <Card className={cn('h-full p-4', href && 'hover:shadow-md')}>
              <p className="text-sm text-text-muted">{label}</p>
              <p className="text-2xl font-bold">{value}</p>
            </Card>
          );
          return href ? (
            <Link key={label} href={href}>
              {body}
            </Link>
          ) : (
            <div key={label}>{body}</div>
          );
        })}
      </div>
      {s.lowStock.length > 0 && (
        <Card>
          <h2 className="mb-2 font-bold">{t('vendor.lowStock')}</h2>
          <ul className="divide-y divide-border">
            {s.lowStock.map((p) => (
              <li
                key={`${p.id}-${p.label}`}
                className="flex items-center justify-between gap-3 py-2"
              >
                <Link href={`/vendor/products/${p.id}`} className="hover:underline">
                  {p.name} ({p.label})
                </Link>
                <span className={cn('font-bold', p.stock ? 'text-warning' : 'text-danger')}>
                  {p.stock ? t('shop.onlyLeft', { count: p.stock }) : t('shop.outOfStock')}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
