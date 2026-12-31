import type { Metadata } from 'next';
import { createTranslator } from '@nextzen/i18n';
import { SUPPORT_PHONE } from '@nextzen/shared';
import { notFound } from 'next/navigation';
import { DirectoryUnavailable } from '@/components/directory/attribution';
import { CityDirectory } from '@/components/directory/city-directory';
import { ListingDetail } from '@/components/directory/listing-detail';
import { JsonLd } from '@/components/json-ld';
import {
  addressLine,
  getDirectorySummary,
  getListing,
  isListingId,
  listingJsonLd,
  localName,
  parseSearch,
  searchDirectory,
  type SearchParams,
} from '@/lib/directory';
import { getLocale } from '@/lib/locale';
import { absoluteUrl, breadcrumbJsonLd, buildMetadata } from '@/lib/seo';
import { getSiteInfo } from '@/lib/site';

/** /city/bettiah/medical-shops (a category) or /city/bettiah/<id> (one listing). */
type Props = {
  params: Promise<{ city: string; slug: string }>;
  searchParams: Promise<SearchParams>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { city, slug } = await params;
  const locale = await getLocale();
  const t = createTranslator(locale);
  const path = `/city/${city}/${slug}`;
  if (isListingId(slug)) {
    const l = await getListing(city, slug).catch(() => null);
    if (!l) return {};
    const place = localName(l.city, locale);
    return buildMetadata({
      title: `${l.name}, ${place}`,
      description: [localName(l.category, locale), addressLine(l, locale), place]
        .filter(Boolean)
        .join(', '),
      path,
      locale,
    });
  }
  const summary = await getDirectorySummary(city).catch(() => null);
  const category = summary?.categories.find((c) => c.slug === slug);
  if (!summary || !category) return {};
  const s = parseSearch(await searchParams);
  const names = { category: localName(category, locale), city: localName(summary, locale) };
  return buildMetadata({
    title: `${names.category}, ${names.city}`,
    description: t('directory.seoCategory', { ...names, total: category.count }),
    path,
    locale,
    noIndex: !!(s.q || s.area || s.near),
  });
}

export default async function CitySlugPage({ params, searchParams }: Props) {
  const { city, slug } = await params;
  const locale = await getLocale();
  const t = createTranslator(locale);
  const crumbs = (cityName: string, name: string) =>
    breadcrumbJsonLd([
      { name: t('nav.home'), path: '/' },
      { name: cityName, path: `/city/${city}` },
      { name, path: `/city/${city}/${slug}` },
    ]);

  if (isListingId(slug)) {
    const data = await Promise.all([getListing(city, slug), getSiteInfo()]).catch(() => null);
    if (!data) return <DirectoryUnavailable locale={locale} />;
    const [listing, site] = data;
    if (!listing) notFound();
    return (
      <>
        <JsonLd
          data={[
            listingJsonLd(listing, listing.city.nameEn, absoluteUrl(`/city/${city}/${slug}`)),
            crumbs(localName(listing.city, locale), listing.name),
          ]}
        />
        <ListingDetail
          listing={listing}
          locale={locale}
          supportWhatsapp={site?.contact.whatsapp || `+91${SUPPORT_PHONE}`}
        />
      </>
    );
  }

  const search = { ...parseSearch(await searchParams), category: slug };
  const data = await Promise.all([getDirectorySummary(city), searchDirectory(city, search)]).catch(
    () => null,
  );
  if (!data) return <DirectoryUnavailable locale={locale} />;
  const [summary, results] = data;
  const category = summary?.categories.find((c) => c.slug === slug);
  if (!summary || !category || !results) notFound();
  return (
    <>
      <JsonLd data={crumbs(localName(summary, locale), localName(category, locale))} />
      <CityDirectory summary={summary} search={search} results={results} locale={locale} />
    </>
  );
}
