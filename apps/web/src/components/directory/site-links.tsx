import { createTranslator, type Locale } from '@nextzen/i18n';
import { DIRECTORY_LINKS, siteLinks } from '@nextzen/shared';
import { localName, type DirectorySearch } from '@/lib/directory';
import { getServiceCategories } from '@/lib/services-api';
import { getCategories } from '@/lib/shop-api';
import { shopHref } from '@/lib/shop-utils';
import { CityLink } from './city-link';

/**
 * Joins the directory to the shop and home services: what this kind of place offers, and where to
 * buy or book it here. With no category or words it shows every home service.
 */
export async function SiteLinks({
  city,
  search,
  locale,
}: {
  city: string;
  search: DirectorySearch;
  locale: Locale;
}) {
  const t = createTranslator(locale);
  const want = siteLinks(search);
  const all = !search.category && !search.q && !search.area && !search.near;
  // Live lists, so a page that staff switched off is never linked.
  const [shop, services] = await Promise.all([
    want.shop.length ? getCategories().catch(() => null) : null,
    all || want.services.length ? getServiceCategories(city).catch(() => null) : null,
  ]);
  const kind = search.category ? DIRECTORY_LINKS[search.category] : undefined;
  const rows = [
    {
      label: t('directory.buyOnline'),
      links: (shop ?? [])
        .filter((c) => want.shop.includes(c.slug))
        .map((c) => ({ ...c, href: shopHref({ category: c.slug }) })),
    },
    {
      label: t('directory.bookHome'),
      links: (services ?? [])
        .filter((c) => all || want.services.includes(c.slug))
        .map((c) => ({ ...c, href: `/services/${c.slug}` })),
    },
  ].filter((r) => r.links.length > 0);
  const trains = search.category === 'transport';
  if (!kind && !rows.length) return null;
  return (
    <aside
      aria-label={t('directory.siteLinks')}
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface-alt p-4"
    >
      {kind && (
        <p>
          <span className="font-semibold">{t('directory.usuallyHere')}</span>{' '}
          {locale === 'hi' ? kind.offersHi : kind.offersEn}
        </p>
      )}
      {rows.map((r) => (
        <div key={r.label} className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{r.label}</span>
          {r.links.map((c) => (
            <CityLink key={c.slug} city={city} href={c.href}>
              <span aria-hidden>{c.icon}</span> {localName(c, locale)}
            </CityLink>
          ))}
        </div>
      ))}
      {trains && (
        <a
          href="https://enquiry.indianrail.gov.in/"
          target="_blank"
          rel="noopener noreferrer"
          className="self-start font-semibold text-primary underline-offset-4 hover:underline"
        >
          {t('directory.trainTimes')}
        </a>
      )}
    </aside>
  );
}
