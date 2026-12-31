import { createTranslator, type Locale } from '@nextzen/i18n';
import { telLink, type DirectoryItem } from '@nextzen/shared';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatPhone } from '@/lib/auth-utils';
import { addressLine, directionsUrl, localName } from '@/lib/directory';

export function ListingCard({
  item,
  city,
  locale,
}: {
  item: DirectoryItem;
  city: string;
  locale: Locale;
}) {
  const t = createTranslator(locale);
  const address = addressLine(item, locale);
  return (
    <Card className="flex h-full flex-col gap-2">
      <p className="text-sm text-text-muted">
        <span aria-hidden>{item.category.icon}</span> {localName(item.category, locale)}
        {item.distanceKm !== null && ` · ${t('directory.km', { km: item.distanceKm })}`}
      </p>
      <h3 className="text-lg font-bold break-words">
        <Link
          href={`/city/${city}/${item.id}`}
          className="underline-offset-4 hover:underline"
          prefetch={false}
        >
          {item.name}
        </Link>
      </h3>
      <p className="break-words text-text-muted">{address || t('directory.noAddress')}</p>
      <div className="mt-auto flex flex-wrap gap-2 pt-2">
        {item.phone && (
          <a href={telLink(item.phone)} className={buttonVariants({ size: 'sm' })}>
            <span aria-hidden>📞</span>
            <span className="sr-only">{t('directory.call')}</span>
            {formatPhone(item.phone)}
          </a>
        )}
        <a
          href={directionsUrl(item, city)}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ size: 'sm', variant: 'outline' })}
        >
          {t('directory.directions')}
        </a>
      </div>
    </Card>
  );
}
