import { createTranslator, type Locale } from '@nextzen/i18n';
import { DIRECTORY_GROUPS, type DirectoryResults, type DirectorySummary } from '@nextzen/shared';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { directoryHref, GROUP_LABELS, localName, type DirectorySearch } from '@/lib/directory';
import { AddShopLink, Attribution } from './attribution';
import { ListingCard } from './listing-card';
import { NearMe } from './near-me';
import { DirectorySearchForm } from './search-form';
import { SiteLinks } from './site-links';

/** A city's directory: search on top, then either the categories or the results. */
export function CityDirectory({
  summary,
  search,
  results,
  locale,
}: {
  summary: DirectorySummary;
  search: DirectorySearch;
  results: DirectoryResults | null;
  locale: Locale;
}) {
  const t = createTranslator(locale);
  const city = localName(summary, locale);
  const category = summary.categories.find((c) => c.slug === search.category);
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
      <nav aria-label={t('directory.title')} className="flex flex-wrap gap-2 text-sm">
        <Link href="/city" className="text-primary underline-offset-4 hover:underline">
          {t('directory.title')}
        </Link>
        <span aria-hidden>/</span>
        {results ? (
          <Link
            href={directoryHref(summary.slug)}
            className="text-primary underline-offset-4 hover:underline"
          >
            {city}
          </Link>
        ) : (
          <span>{city}</span>
        )}
        {category && (
          <>
            <span aria-hidden>/</span>
            <span>{localName(category, locale)}</span>
          </>
        )}
      </nav>
      <header>
        <h1 className="text-2xl font-extrabold sm:text-3xl">
          {category ? `${localName(category, locale)}, ${city}` : t('directory.heading', { city })}
        </h1>
        {!results && (
          <p className="mt-2 text-text-muted">{t('directory.intro', { total: summary.total })}</p>
        )}
      </header>
      <Card className="flex flex-col gap-4">
        <DirectorySearchForm
          key={JSON.stringify(search)}
          summary={summary}
          search={search}
          locale={locale}
        />
        <NearMe city={summary.slug} search={search} />
      </Card>
      <SiteLinks city={summary.slug} search={search} locale={locale} />
      {results ? (
        <Results summary={summary} search={search} results={results} locale={locale} />
      ) : (
        <Browse summary={summary} locale={locale} />
      )}
      <AddShopLink locale={locale} />
      <Attribution locale={locale} />
    </div>
  );
}

function Browse({ summary, locale }: { summary: DirectorySummary; locale: Locale }) {
  const t = createTranslator(locale);
  return (
    <>
      {DIRECTORY_GROUPS.map((g) => {
        const list = summary.categories.filter((c) => c.group === g);
        return (
          list.length > 0 && (
            <section key={g} aria-labelledby={`g-${g}`}>
              <h2 id={`g-${g}`} className="mb-3 text-xl font-bold">
                {t(GROUP_LABELS[g])}
              </h2>
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((c) => (
                  <li key={c.slug}>
                    <Link
                      href={directoryHref(summary.slug, { category: c.slug })}
                      prefetch={false}
                      className="flex h-full items-center gap-3 rounded-lg border border-border bg-surface p-4 hover:bg-surface-alt"
                    >
                      <span aria-hidden className="text-2xl">
                        {c.icon}
                      </span>
                      <span className="flex-1 font-semibold">{localName(c, locale)}</span>
                      <span className="text-sm text-text-muted">{c.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )
        );
      })}
      <section aria-labelledby="areas">
        <h2 id="areas" className="mb-3 text-xl font-bold">
          {t('directory.popularAreas')}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {summary.areas.map((a) => (
            <li key={a.nameEn}>
              <Link
                href={directoryHref(summary.slug, { area: a.nameEn })}
                prefetch={false}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                {localName(a, locale)}
                <span className="font-normal text-text-muted">{a.count}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Results({
  summary,
  search,
  results,
  locale,
}: {
  summary: DirectorySummary;
  search: DirectorySearch;
  results: DirectoryResults;
  locale: Locale;
}) {
  const t = createTranslator(locale);
  const pageLink = (page: number, label: string, show: boolean) =>
    show && (
      <Link
        href={directoryHref(summary.slug, { ...search, page })}
        prefetch={false}
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
      >
        {label}
      </Link>
    );
  return (
    <section aria-label={t('directory.results', { total: results.total })}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="font-semibold">
          {results.total ? t('directory.results', { total: results.total }) : t('directory.none')}
          {results.fuzzy && (
            <span className="block text-sm font-normal text-text-muted">
              {t('directory.fuzzy')}
            </span>
          )}
        </p>
        <Link
          href={directoryHref(summary.slug)}
          className={buttonVariants({ variant: 'ghost', size: 'sm' })}
        >
          {t(search.q || search.area ? 'directory.clear' : 'directory.allCategories')}
        </Link>
      </div>
      {results.total === 0 && <p className="text-text-muted">{t('directory.noneHint')}</p>}
      <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {results.items.map((i) => (
          <li key={i.id} className="min-w-0">
            <ListingCard item={i} city={summary.slug} locale={locale} />
          </li>
        ))}
      </ul>
      {results.pages > 1 && (
        <nav
          aria-label={t('directory.pageOf', { page: results.page, pages: results.pages })}
          className="mt-6 flex items-center justify-center gap-4"
        >
          {pageLink(results.page - 1, t('directory.prev'), results.page > 1)}
          <span className="text-sm">
            {t('directory.pageOf', { page: results.page, pages: results.pages })}
          </span>
          {pageLink(results.page + 1, t('directory.next'), results.page < results.pages)}
        </nav>
      )}
    </section>
  );
}
