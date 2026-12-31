'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { syncPush } from '@/lib/push';
import { cn } from '@/lib/utils';
import { useI18n } from '../i18n-provider';
import { useSession } from '../session-provider';
import { buttonVariants } from '../ui/button';

const REFRESH_MS = 60_000;

/** Bell with the number of new alerts. */
export function AlertBell() {
  const { t, locale } = useI18n();
  const { status, api } = useSession();
  const path = usePathname();
  const [count, setCount] = useState(0);

  const load = useCallback(() => {
    if (document.hidden) return;
    api
      .get<{ count: number }>('/alerts/unread')
      .then((r) => setCount(r.count))
      .catch(() => undefined); // the next round tries again
  }, [api]);
  useEffect(() => {
    if (status !== 'in') return setCount(0);
    load();
    const timer = setInterval(load, REFRESH_MS);
    document.addEventListener('visibilitychange', load);
    navigator.serviceWorker?.addEventListener('message', load);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', load);
      navigator.serviceWorker?.removeEventListener('message', load);
    };
  }, [status, load]);
  useEffect(() => {
    if (status === 'in') void syncPush(api, locale).catch(() => undefined);
  }, [status, api, locale]);

  if (status !== 'in') return null;
  const shown = path === '/alerts' ? 0 : count; // that page marks them as seen
  return (
    <Link
      href="/alerts"
      onClick={() => setCount(0)}
      aria-label={shown ? t('alerts.unread', { count: shown }) : t('alerts.title')}
      className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'relative px-2')}
    >
      <span aria-hidden className="text-xl">
        🔔
      </span>
      {shown > 0 && (
        <span className="absolute -top-1 right-0 min-w-5 rounded-full bg-danger px-1 text-center text-xs leading-5 font-bold text-surface">
          {shown > 99 ? '99+' : shown}
        </span>
      )}
    </Link>
  );
}
