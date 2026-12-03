'use client';

import Link from 'next/link';
import { buttonVariants } from './ui/button';
import { LanguageToggle } from './language-toggle';
import { useI18n } from './i18n-provider';
import { useSession } from './session-provider';

export function SiteHeader() {
  const { t } = useI18n();
  const { status, user } = useSession();
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2 font-display text-xl font-extrabold">
          <span aria-hidden className="size-3 rounded-full bg-accent" />
          <span className="text-primary">{t('app.name')}</span>
        </Link>
        <div className="ml-auto flex items-center gap-2">
          <LanguageToggle />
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
