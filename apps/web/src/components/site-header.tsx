'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ADMIN_PERMISSIONS } from '@/lib/admin';
import { cn } from '@/lib/utils';
import { useCart } from './cart-provider';
import { AlertBell } from './alerts/alert-bell';
import { CityPicker } from './city-provider';
import { useI18n } from './i18n-provider';
import { LanguageToggle } from './language-toggle';
import { useSession } from './session-provider';
import { SearchForm } from './shop/search-form';
import { buttonVariants } from './ui/button';

function Badge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="min-w-5 rounded-full bg-accent px-1 text-center text-xs leading-5 font-bold text-on-accent">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export function SiteHeader() {
  const { t } = useI18n();
  const { status, user, permissions } = useSession();
  const { count } = useCart();
  const isStaff = permissions.some((p) => ADMIN_PERMISSIONS.includes(p));
  const isVendor = user?.roles.includes('vendor');
  const isWorker = user?.roles.includes('service_provider');
  const ghost = buttonVariants({ variant: 'ghost', size: 'sm' });
  const search = { label: t('common.search'), placeholder: t('shop.searchPlaceholder') };
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-surface/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-3">
        <Link href="/" className="flex shrink-0 items-center" aria-label={t('app.name')}>
          <Image
            src="/brand/logo.png"
            alt={t('app.name')}
            width={203}
            height={159}
            priority
            className="h-11 w-auto rounded-md"
          />
        </Link>
        <CityPicker className="shrink-0" />
        <SearchForm {...search} className="hidden md:flex" />
        <nav
          className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2"
          aria-label={t('app.name')}
        >
          <Link href="/services" className={cn(ghost, 'hidden lg:inline-flex')}>
            {t('nav.services')}
          </Link>
          <Link href="/city" className={cn(ghost, 'hidden lg:inline-flex')}>
            {t('directory.title')}
          </Link>
          <LanguageToggle />
          <AlertBell />
          {isStaff && (
            <Link href="/admin" className={cn(ghost, 'hidden sm:inline-flex')}>
              {t('admin.admin')}
            </Link>
          )}
          {isVendor && (
            <Link href="/vendor" className={cn(ghost, 'hidden sm:inline-flex')}>
              {t('vendor.myShop')}
            </Link>
          )}
          {isWorker && (
            <Link href="/provider" className={cn(ghost, 'hidden sm:inline-flex')}>
              {t('provider.title')}
            </Link>
          )}
          <Link href="/cart" className={cn(ghost, 'hidden md:inline-flex')}>
            {t('nav.cart')} <Badge count={count} />
          </Link>
          <span className="hidden md:block">
            {status === 'loading' ? (
              <span
                className="block h-9 w-20 animate-pulse rounded-md bg-surface-alt"
                aria-hidden
              />
            ) : status === 'in' ? (
              <Link href="/account" className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                {user?.name?.split(' ')[0] ?? t('nav.account')}
              </Link>
            ) : (
              <Link
                href="/login"
                className={cn(buttonVariants({ size: 'sm' }), 'whitespace-nowrap')}
              >
                {t('auth.login')}
              </Link>
            )}
          </span>
        </nav>
      </div>
      <div className="px-4 pb-3 md:hidden">
        <SearchForm {...search} />
      </div>
    </header>
  );
}

/** Phone navigation, fixed to the bottom edge like the shopping apps people already use. */
export function BottomNav() {
  const { t } = useI18n();
  const { status } = useSession();
  const { count } = useCart();
  const path = usePathname();
  if (path.startsWith('/admin')) return null;
  const tabs = [
    { href: '/', icon: '🏠', label: t('nav.home') },
    { href: '/shop', icon: '🛍️', label: t('nav.shop') },
    { href: '/services', icon: '🛠️', label: t('nav.services') },
    { href: '/cart', icon: '🛒', label: t('nav.cart'), count },
    { href: '/orders', icon: '📦', label: t('shop.ordersTab') },
    status === 'out'
      ? { href: '/login', icon: '👤', label: t('auth.login') }
      : { href: '/account', icon: '👤', label: t('nav.account') },
  ];
  return (
    <nav
      aria-label={t('shop.mainMenu')}
      className="sticky bottom-0 z-10 grid grid-cols-6 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {tabs.map((tab) => {
        const on =
          tab.href === '/'
            ? path === '/'
            : path.startsWith(tab.href) || (tab.href === '/orders' && path.startsWith('/bookings'));
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={on ? 'page' : undefined}
            className={cn(
              'relative flex flex-col items-center py-1.5 text-xs',
              on ? 'font-bold text-primary' : 'text-text-muted',
            )}
          >
            <span aria-hidden className={cn('text-xl leading-7', !on && 'grayscale')}>
              {tab.icon}
            </span>
            {tab.label}
            <span className="absolute top-0.5 left-[55%]">
              <Badge count={tab.count ?? 0} />
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
