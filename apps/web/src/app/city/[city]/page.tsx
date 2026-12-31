import type { Metadata } from 'next';
import { createTranslator } from '@nextzen/i18n';
import { notFound } from 'next/navigation';
import { DirectoryUnavailable } from '@/components/directory/attribution';
import { CityDirectory } from '@/components/directory/city-directory';
import { JsonLd } from '@/components/json-ld';
import {
  getDirectorySummary,
  localName,
  parseSearch,
  searchDirectory,
  type SearchParams,
} from '@/lib/directory';
import { getLocale } from '@/lib/locale';
import { breadcrumbJsonLd, buildMetadata } from '@/lib/seo';

type Props = { params: Promise<{ city: string }>; searchParams: Promise<SearchParams> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { city } = await params;
  const s = parseSearch(await searchParams);
  const locale = await getLocale();
  const summary = await getDirectorySummary(city).catch(() => null);
  if (!summary) return {};
  const t = createTranslator(locale);
  const name = localName(summary, locale);
  return buildMetadata({
    title: t('directory.heading', { city: name }),
    description: t('directory.seoCity', { city: name }),
    path: `/city/${city}`,
    locale,
    noIndex: !!(s.q || s.area || s.near),
  });
}

export default async function CityPage({ params, searchParams }: Props) {
  const { city } = await params;
  const search = parseSearch(await searchParams);
  const locale = await getLocale();
  const searching = !!(search.q || search.area || search.near);
  const data = await Promise.all([
    getDirectorySummary(city),
    searching ? searchDirectory(city, search) : null,
  ]).catch(() => null);
  if (!data) return <DirectoryUnavailable locale={locale} />;
  const [summary, results] = data;
  if (!summary || (searching && !results)) notFound();
  const t = createTranslator(locale);
  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: t('nav.home'), path: '/' },
          { name: t('directory.title'), path: '/city' },
          { name: localName(summary, locale), path: `/city/${city}` },
        ])}
      />
      <CityDirectory summary={summary} search={search} results={results} locale={locale} />
    </>
  );
}
