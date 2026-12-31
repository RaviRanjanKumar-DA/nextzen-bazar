import { formatINR, type ServiceCategoryCard } from '@nextzen/shared';
import { createTranslator, type Locale } from '@nextzen/i18n';
import Link from 'next/link';
import { cityName } from '@/lib/shop-utils';

export function ServiceGrid({ items, locale }: { items: ServiceCategoryCard[]; locale: Locale }) {
  const t = createTranslator(locale);
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((c) => (
        <li key={c.slug}>
          <Link
            href={`/services/${c.slug}`}
            className="flex h-full items-center gap-3 rounded-lg border border-border bg-surface p-3 transition-shadow hover:shadow-md sm:p-4"
          >
            <span aria-hidden className="text-3xl">
              {c.icon}
            </span>
            <span className="min-w-0">
              <span className="block leading-tight font-semibold">{cityName(c, locale)}</span>
              {c.fromPaise !== null && (
                <span className="text-sm text-text-muted">
                  {t('services.from', { price: formatINR(c.fromPaise) })}
                </span>
              )}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
