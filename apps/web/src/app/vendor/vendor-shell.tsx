'use client';

import type { VendorView } from '@nextzen/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, type ReactNode } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { AlertSwitch } from '@/components/alerts/alert-switch';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { useAction, useLoad, useLoggedIn } from '@/lib/use-load';
import { cn } from '@/lib/utils';
import { ShopForm } from './shop-form';

type Mine = { vendor: VendorView | null };
const Ctx = createContext<{ vendor: VendorView; update: (v: VendorView) => void } | null>(null);
export function useVendor() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useVendor outside VendorShell');
  return v;
}

const TABS = [
  { href: '/vendor', key: 'vendor.dashboard' },
  { href: '/vendor/orders', key: 'vendor.orders' },
  { href: '/vendor/returns', key: 'returns.title' },
  { href: '/vendor/products', key: 'vendor.products' },
  { href: '/vendor/account', key: 'payouts.title' },
  { href: '/vendor/settings', key: 'vendor.settings' },
] as const;

/** Shows the application form, the waiting screen or the dashboard, depending on the shop's state. */
export function VendorShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { api } = useSession();
  const path = usePathname();
  useLoggedIn();
  const { data, setData, error } = useLoad('vendor', (a) => a.get<Mine>('/vendor'));
  const act = useAction();
  const update = (vendor: VendorView) => setData({ vendor });

  if (!data)
    return (
      <div className="p-8 text-center text-text-muted">
        {error ? <Notice kind="error">{error}</Notice> : t('common.loading')}
      </div>
    );
  const { vendor } = data;
  if (!vendor || vendor.status !== 'approved') {
    const state = vendor && vendor.status !== 'approved' ? vendor.status : 'pending';
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">{vendor ? vendor.shopName : t('sell.cta')}</h1>
        {vendor && (
          <Card
            role="status"
            className={cn(
              'border-l-4',
              vendor.status === 'pending' ? 'border-l-accent' : 'border-l-danger',
            )}
          >
            <p className="font-bold">{t(`vendor.${state}`)}</p>
            <p className="text-text-muted">{vendor.statusReason ?? t(`vendor.${state}Text`)}</p>
          </Card>
        )}
        {vendor?.status !== 'suspended' && (
          <Card>
            <ShopForm vendor={vendor} onSaved={update} />
          </Card>
        )}
      </div>
    );
  }

  return (
    <Ctx.Provider value={{ vendor, update }}>
      <div className="mx-auto max-w-6xl px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{vendor.shopName}</h1>
          <div className="flex items-center gap-3">
            <span className={cn('font-semibold', vendor.isOpen ? 'text-success' : 'text-danger')}>
              {vendor.isOpen ? t('vendor.open') : t('vendor.closed')}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={act.busy}
              onClick={() =>
                void act.run(async () =>
                  setData(await api.put<Mine>('/vendor/open', { isOpen: !vendor.isOpen })),
                )
              }
            >
              {vendor.isOpen ? t('vendor.closeShop') : t('vendor.openShop')}
            </Button>
          </div>
        </div>
        {act.error && <Notice kind="error">{act.error}</Notice>}
        <nav className="mt-4 flex overflow-x-auto border-b border-border">
          {TABS.map((tab) => {
            const on = tab.href === '/vendor' ? path === tab.href : path.startsWith(tab.href);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'border-b-2 px-4 py-2 font-semibold whitespace-nowrap',
                  on
                    ? 'border-primary text-primary'
                    : 'border-transparent text-text-muted hover:text-text',
                )}
              >
                {t(tab.key)}
              </Link>
            );
          })}
        </nav>
        <div className="flex flex-col gap-4 py-6">
          <AlertSwitch onlyWhenOff />
          <div>{children}</div>
        </div>
      </div>
    </Ctx.Provider>
  );
}
