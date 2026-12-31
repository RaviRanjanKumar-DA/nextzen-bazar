'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useCity } from '@/components/city-provider';
import { buttonVariants } from '@/components/ui/button';

/** Link to a shop or service page that also switches the site to the city being looked at. */
export function CityLink({
  city,
  href,
  children,
}: {
  city: string;
  href: string;
  children: ReactNode;
}) {
  const site = useCity();
  return (
    <Link
      href={href}
      prefetch={false}
      onClick={() => city !== site.city.slug && site.setCity(city)}
      className={buttonVariants({ variant: 'outline', size: 'sm' })}
    >
      {children}
    </Link>
  );
}
