'use client';

import { formatDateTimeIST, type DashboardStats } from '@nextzen/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';
import { formatPhone } from '@/lib/auth-utils';

export default function AdminDashboard() {
  const { t, locale } = useI18n();
  const { api, permissions } = useSession();
  const [d, setD] = useState<DashboardStats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!permissions.includes('users.read.all')) return;
    api
      .get<DashboardStats>('/admin/dashboard')
      .then(setD)
      .catch((e: unknown) => setError(apiMessage(e, t('errors.generic'))));
  }, [api, permissions, t]);

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!d) return <p className="text-text-muted">{t('common.loading')}</p>;

  const tiles: [string, number][] = [
    [t('admin.todayNewUsers'), d.today.newUsers],
    [t('admin.todayLogins'), d.today.logins],
    [t('admin.totalUsers'), d.users.total],
    [t('admin.staffCount'), d.users.staff],
    [t('admin.blockedUsers'), d.users.blocked],
    [t('admin.liveCities'), d.activeCities],
  ];
  return (
    <div className="flex flex-col gap-4">
      {d.maintenance && (
        <Link
          href="/admin/maintenance"
          className="rounded-md border border-warning bg-warning/10 px-4 py-3 font-semibold"
        >
          {t('admin.maintenanceOnBanner')}
        </Link>
      )}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map(([label, n]) => (
          <li key={label}>
            <Card className="flex flex-col gap-1">
              <span className="text-sm text-text-muted">{label}</span>
              <span className="text-3xl font-bold tabular-nums">{n.toLocaleString('en-IN')}</span>
            </Card>
          </li>
        ))}
      </ul>

      <Card className="flex flex-col gap-2">
        <h2 className="font-bold">{t('admin.staffNo2fa')}</h2>
        {d.staffWithout2fa.length ? (
          <>
            <p className="text-sm text-text-muted">{t('admin.staffNo2faHint')}</p>
            <ul className="divide-y divide-border">
              {d.staffWithout2fa.map((u) => (
                <li key={u.id} className="flex justify-between gap-2 py-2">
                  <span className="font-semibold">{u.name ?? formatPhone(u.phone)}</span>
                  <span className="text-sm text-text-muted">{u.roles.join(', ')}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="text-success">{t('admin.allProtected')}</p>
        )}
      </Card>

      <Card className="flex flex-col gap-2">
        <h2 className="font-bold">{t('admin.recentActivity')}</h2>
        <ul className="divide-y divide-border">
          {d.recent.map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
              <span className="font-mono">{r.action}</span>
              <span className="text-text-muted">
                {r.actorName ?? '—'} · {formatDateTimeIST(r.createdAt, locale)}
              </span>
            </li>
          ))}
        </ul>
        {permissions.includes('audit.read') && (
          <Link
            href="/admin/activity"
            className="text-sm font-semibold text-primary hover:underline"
          >
            {t('admin.activity')} →
          </Link>
        )}
      </Card>
    </div>
  );
}
