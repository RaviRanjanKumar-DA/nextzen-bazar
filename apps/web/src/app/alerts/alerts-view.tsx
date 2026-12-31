'use client';

import { formatDateTimeIST, type AlertView, type Paged } from '@nextzen/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AlertSwitch } from '@/components/alerts/alert-switch';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { EmptyState } from '@/components/shop/bits';
import { Pager } from '@/components/shop/pager';
import { Notice } from '@/components/ui/notice';
import { useLoad, useLoggedIn } from '@/lib/use-load';
import { cn } from '@/lib/utils';

export function AlertsView() {
  const { t, locale } = useI18n();
  const { api } = useSession();
  useLoggedIn();
  const [page, setPage] = useState(1);
  const { data, error } = useLoad(`alerts-${page}`, (a) =>
    a.get<Paged<AlertView>>('/alerts', { query: { page } }),
  );
  // Seen now; the list on screen keeps showing which ones were new.
  const hasNew = !!data?.items.some((a) => a.isNew);
  useEffect(() => {
    if (hasNew) void api.post('/alerts/read', {}).catch(() => undefined);
  }, [hasNew, api]);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('alerts.title')}</h1>
      <AlertSwitch />
      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <p className="text-text-muted">{t('common.loading')}</p>}
      {data && !data.total && (
        <EmptyState icon="🔔" title={t('alerts.none')} text={t('alerts.noneText')} />
      )}
      {!!data?.total && (
        <ul className="divide-y divide-border rounded-lg border border-border bg-surface">
          {data.items.map((a) => (
            <li key={a.id}>
              <Link
                href={a.path}
                className={cn(
                  'flex flex-col gap-0.5 border-l-4 p-4 hover:bg-surface-alt',
                  a.isNew ? 'border-l-primary font-semibold' : 'border-l-transparent',
                )}
              >
                {t(`alerts.${a.event}`, a.vars)}
                <span className="text-sm font-normal text-text-muted">
                  {formatDateTimeIST(a.createdAt, locale)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
