'use client';

import type { ProviderView } from '@nextzen/shared';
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
import { PhotoCard } from './photo-card';
import { ProviderForm } from './provider-form';

type Mine = { provider: ProviderView | null };
const Ctx = createContext<{ provider: ProviderView; update: (p: ProviderView) => void } | null>(
  null,
);
export function useProvider() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useProvider outside ProviderShell');
  return v;
}

const TABS = [
  { href: '/provider', key: 'provider.home' },
  { href: '/provider/jobs', key: 'provider.jobs' },
  { href: '/provider/account', key: 'payouts.title' },
  { href: '/provider/settings', key: 'provider.settings' },
] as const;

/** Shows the application form, the waiting screen or the jobs, depending on the worker's state. */
export function ProviderShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { api } = useSession();
  const path = usePathname();
  useLoggedIn();
  const { data, setData, error } = useLoad('provider', (a) => a.get<Mine>('/provider'));
  const act = useAction();
  const update = (provider: ProviderView) => setData({ provider });

  if (!data)
    return (
      <div className="p-8 text-center text-text-muted">
        {error ? <Notice kind="error">{error}</Notice> : t('common.loading')}
      </div>
    );
  const { provider: p } = data;
  if (!p || p.status !== 'approved')
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
        <h1 className="text-2xl font-bold">{p ? p.name : t('work.cta')}</h1>
        {p && p.status !== 'approved' && (
          <Card
            role="status"
            className={cn(
              'border-l-4',
              p.status === 'pending' ? 'border-l-accent' : 'border-l-danger',
            )}
          >
            <p className="font-bold">{t(`provider.${p.status}`)}</p>
            <p className="text-text-muted">{p.statusReason ?? t(`provider.${p.status}Text`)}</p>
          </Card>
        )}
        {p && p.status !== 'suspended' && <PhotoCard provider={p} onSaved={update} />}
        {p?.status !== 'suspended' && (
          <Card>
            <ProviderForm provider={p} onSaved={update} />
          </Card>
        )}
      </div>
    );

  return (
    <Ctx.Provider value={{ provider: p, update }}>
      <div className="mx-auto max-w-5xl px-4 py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">{p.name}</h1>
          <div className="flex items-center gap-3">
            <span className={cn('font-semibold', p.isOnline ? 'text-success' : 'text-danger')}>
              {p.isOnline ? t('provider.online') : t('provider.offline')}
            </span>
            <Button
              size="sm"
              variant="outline"
              disabled={act.busy}
              onClick={() =>
                void act.run(async () =>
                  setData(await api.put<Mine>('/provider/online', { isOnline: !p.isOnline })),
                )
              }
            >
              {p.isOnline ? t('provider.goOffline') : t('provider.goOnline')}
            </Button>
          </div>
        </div>
        {act.error && <Notice kind="error">{act.error}</Notice>}
        <nav className="mt-4 flex overflow-x-auto border-b border-border">
          {TABS.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={path === tab.href ? 'page' : undefined}
              className={cn(
                'border-b-2 px-4 py-2 font-semibold whitespace-nowrap',
                path === tab.href
                  ? 'border-primary text-primary'
                  : 'border-transparent text-text-muted hover:text-text',
              )}
            >
              {t(tab.key)}
            </Link>
          ))}
        </nav>
        <div className="flex flex-col gap-4 py-6">
          <AlertSwitch onlyWhenOff />
          <div>{children}</div>
        </div>
      </div>
    </Ctx.Provider>
  );
}
