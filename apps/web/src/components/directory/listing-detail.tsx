import { createTranslator, type Locale } from '@nextzen/i18n';
import { formatDateIST, telLink, whatsappLink, type DirectoryDetail } from '@nextzen/shared';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatPhone } from '@/lib/auth-utils';
import {
  addressLine,
  directionsUrl,
  directoryHref,
  localName,
  providerName,
} from '@/lib/directory';
import { absoluteUrl } from '@/lib/seo';
import { Attribution } from './attribution';

export function ListingDetail({
  listing: l,
  locale,
  supportWhatsapp,
}: {
  listing: DirectoryDetail;
  locale: Locale;
  supportWhatsapp: string;
}) {
  const t = createTranslator(locale);
  const link = 'text-primary underline-offset-4 hover:underline';
  const rows: [string, React.ReactNode][] = [
    [t('directory.category'), localName(l.category, locale)],
    [t('directory.address'), addressLine(l, locale) || t('directory.noAddress')],
    [t('directory.phone'), l.phone ? formatPhone(l.phone) : t('directory.noPhone')],
  ];
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-8">
      <nav aria-label={t('directory.title')} className="flex flex-wrap gap-2 text-sm">
        <Link href={directoryHref(l.city.slug)} className={link}>
          {localName(l.city, locale)}
        </Link>
        <span aria-hidden>/</span>
        <Link href={directoryHref(l.city.slug, { category: l.category.slug })} className={link}>
          {localName(l.category, locale)}
        </Link>
      </nav>
      <Card className="flex flex-col gap-5 p-6 sm:p-8">
        <h1 className="text-2xl font-extrabold break-words sm:text-3xl">
          <span aria-hidden>{l.category.icon}</span> {l.name}
        </h1>
        <dl className="grid gap-3 sm:grid-cols-[8rem_1fr]">
          {rows.map(([k, v]) => (
            <div key={k} className="sm:contents">
              <dt className="text-sm text-text-muted">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap gap-3">
          {l.phone && (
            <a href={telLink(l.phone)} className={buttonVariants()}>
              <span aria-hidden>📞</span> {t('directory.call')}
            </a>
          )}
          <a
            href={directionsUrl(l, l.city.nameEn)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('directory.directions')}
          </a>
          {l.website && (
            <a
              href={l.website}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className={buttonVariants({ variant: 'outline' })}
            >
              {t('directory.website')}
            </a>
          )}
        </div>
        <p className="text-sm text-text-muted">
          {l.source.dataset === 'owner'
            ? t('directory.ownerSource')
            : l.source.dataset === 'osm'
              ? t('directory.sourceOsm')
              : t('directory.source', { provider: providerName(l.source.provider) })}
          {l.source.updatedAt &&
            ` · ${t('directory.sourceUpdated', { date: formatDateIST(l.source.updatedAt, locale) })}`}
          <a
            href={whatsappLink(
              supportWhatsapp,
              t('directory.reportText', {
                name: l.name,
                url: absoluteUrl(`/city/${l.city.slug}/${l.id}`),
              }),
            )}
            target="_blank"
            rel="noopener noreferrer"
            className={`mt-2 block ${link}`}
          >
            {t('directory.report')}
          </a>
        </p>
      </Card>
      {l.source.dataset !== 'owner' && <Attribution locale={locale} />}
    </div>
  );
}
