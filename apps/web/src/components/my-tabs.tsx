'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { useI18n } from './i18n-provider';

/** Switches between shop orders and service bookings. */
export function MyTabs() {
  const { t } = useI18n();
  const path = usePathname();
  return (
    <nav className="flex border-b border-border">
      {(
        [
          ['/orders', 'nav.orders'],
          ['/bookings', 'bookings.title'],
        ] as const
      ).map(([href, key]) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? 'page' : undefined}
          className={cn(
            'border-b-2 px-4 py-2 font-semibold',
            path === href ? 'border-primary text-primary' : 'border-transparent text-text-muted',
          )}
        >
          {t(key)}
        </Link>
      ))}
    </nav>
  );
}
