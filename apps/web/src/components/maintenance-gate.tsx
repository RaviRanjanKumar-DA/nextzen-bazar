'use client';

import {
  isStaff,
  SUPPORT_PHONE,
  telLink,
  type MaintenanceSettings,
  type SiteInfo,
} from '@nextzen/shared';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { formatPhone } from '@/lib/auth-utils';
import { useI18n } from './i18n-provider';
import { useSession } from './session-provider';
import { Button } from './ui/button';
import { Card } from './ui/card';

/** Still reachable during maintenance: login, account, policies, admin. */
const OPEN = ['/login', '/account', '/admin', '/legal', '/about'];

export function MaintenanceGate({
  maintenance: initial,
  children,
}: {
  maintenance: MaintenanceSettings | null;
  children: ReactNode;
}) {
  const { t, locale } = useI18n();
  const { status, user } = useSession();
  const path = usePathname();
  // The server copy can be a minute old; the API's own copy updates instantly.
  const [maintenance, setMaintenance] = useState(initial);
  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/v1/site`, { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<SiteInfo>) : null))
      .then((s) => s && setMaintenance(s.maintenance))
      .catch(() => undefined);
  }, [path]);
  if (!maintenance?.enabled) return children;
  const staff = status === 'in' && isStaff(user?.roles ?? []);
  if (staff)
    return (
      <>
        <Link
          href="/admin/maintenance"
          className="block bg-warning/20 px-4 py-2 text-center text-sm font-semibold"
        >
          {t('admin.maintenanceOnBanner')}
        </Link>
        {children}
      </>
    );
  if (status === 'loading' || OPEN.some((p) => path === p || path.startsWith(`${p}/`)))
    return children;
  return (
    <div className="mx-auto flex max-w-lg flex-col px-4 py-16">
      <Card className="flex flex-col items-center gap-4 p-8 text-center" role="status">
        <span aria-hidden className="text-5xl">
          🛠️
        </span>
        <h1 className="text-2xl font-bold">{t('maint.title')}</h1>
        <p className="text-lg text-text-muted" lang={locale}>
          {maintenance.message[locale]}
        </p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          {t('maint.retry')}
        </Button>
        <a href={telLink(`+91${SUPPORT_PHONE}`)} className="text-sm text-primary hover:underline">
          {t('maint.callUs', { phone: formatPhone(`+91${SUPPORT_PHONE}`) })}
        </a>
      </Card>
    </div>
  );
}
