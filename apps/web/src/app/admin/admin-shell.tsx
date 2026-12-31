'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Card } from '@/components/ui/card';
import { ADMIN_PERMISSIONS } from '@/lib/admin';
import { cn } from '@/lib/utils';

const TABS = [
  { href: '/admin', key: 'admin.dashboard', perm: 'users.read.all' },
  { href: '/admin/orders', key: 'adminShop.orders', perm: 'orders.read.all' },
  { href: '/admin/returns', key: 'returns.title', perm: 'orders.read.all' },
  { href: '/admin/refunds', key: 'adminPay.title', perm: 'orders.read.all' },
  { href: '/admin/accounts', key: 'adminOffers.accounts', perm: 'payouts.manage' },
  { href: '/admin/coupons', key: 'adminOffers.coupons', perm: 'catalog.manage.all' },
  { href: '/admin/directory', key: 'directory.adminTab', perm: 'catalog.manage.all' },
  { href: '/admin/vendors', key: 'adminShop.vendors', perm: 'kyc.approve' },
  { href: '/admin/products', key: 'adminShop.products', perm: 'catalog.manage.all' },
  { href: '/admin/shop', key: 'adminShop.settings', perm: 'catalog.manage.all' },
  { href: '/admin/bookings', key: 'adminServices.bookings', perm: 'orders.read.all' },
  { href: '/admin/providers', key: 'adminServices.providers', perm: 'kyc.approve' },
  { href: '/admin/services', key: 'adminServices.settings', perm: 'catalog.manage.all' },
  { href: '/admin/users', key: 'admin.users', perm: 'users.read.all' },
  { href: '/admin/roles', key: 'admin.roles', perm: 'users.read.all' },
  { href: '/admin/activity', key: 'admin.activity', perm: 'audit.read' },
  { href: '/admin/pages', key: 'admin.pages', perm: 'settings.manage' },
  { href: '/admin/modules', key: 'admin.modulesTab', perm: 'settings.manage' },
  { href: '/admin/maintenance', key: 'admin.maintenance', perm: 'settings.manage' },
  { href: '/admin/contact', key: 'admin.contact', perm: 'settings.manage' },
  { href: '/admin/whatsapp', key: 'whatsapp.adminTab', perm: 'settings.manage' },
  { href: '/admin/legal', key: 'admin.legal', perm: 'settings.manage' },
  { href: '/admin/ai', key: 'admin.ai', perm: 'ai.manage' },
] as const;

export function AdminShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { status, permissions } = useSession();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (status === 'out') router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [status, path, router]);

  if (status !== 'in' || !permissions.length)
    return <p className="p-8 text-center text-text-muted">{t('common.loading')}</p>;
  if (!permissions.some((p) => ADMIN_PERMISSIONS.includes(p)))
    return (
      <Card className="mx-auto my-10 max-w-md text-center">
        <p role="alert">{t('admin.noAccess')}</p>
      </Card>
    );
  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      <h1 className="text-2xl font-bold">{t('admin.title')}</h1>
      <nav className="mt-4 flex flex-wrap gap-x-1 border-b border-border">
        {TABS.filter((tab) => permissions.includes(tab.perm)).map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={path === tab.href ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 px-4 py-2 font-semibold whitespace-nowrap',
              path === tab.href
                ? 'border-primary text-primary'
                : 'border-transparent text-text-muted hover:text-text',
            )}
          >
            {t(tab.key)}
          </Link>
        ))}
      </nav>
      <div className="py-6">{children}</div>
    </div>
  );
}
