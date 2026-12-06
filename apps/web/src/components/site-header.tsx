'use client';

import Image from 'next/image';
import Link from 'next/link';
import { ADMIN_PERMISSIONS } from '@/lib/admin';
import { buttonVariants } from './ui/button';
import { LanguageToggle } from './language-toggle';
import { useI18n } from './i18n-provider';
import { useSession } from './session-provider';

export function SiteHeader() {
  const { t } = useI18n();
  const { status, user, permissions } = useSession();
  const isStaff = permissions.some((p) => ADMIN_PERMISSIONS.includes(p));
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <Link href="/" className="flex items-center" aria-label={t('app.name')}>
          <Image
            src="/brand/logo.png"
            alt={t('app.name')}
            width={203}
            height={159}
            priority
            className="h-11 w-auto rounded-md"
          />
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <LanguageToggle />
          {isStaff && (
            <Link href="/admin" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              {t('admin.admin')}
            </Link>
          )}
          {status === 'loading' ? (
            <span className="h-9 w-20 animate-pulse rounded-md bg-surface-alt" aria-hidden />
          ) : status === 'in' ? (
            <Link href="/account" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
              {user?.name?.split(' ')[0] ?? t('nav.account')}
            </Link>
          ) : (
            <Link href="/login" className={buttonVariants({ size: 'sm' })}>
              {t('auth.login')}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
