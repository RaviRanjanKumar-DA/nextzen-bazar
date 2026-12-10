import { createTranslator, type Locale } from '@nextzen/i18n';
import { formatDateIST, type PublicPage } from '@nextzen/shared';
import Link from 'next/link';
import { pageHref, pageSummary, toBlocks } from '@/lib/pages';
import { breadcrumbJsonLd, webPageJsonLd } from '@/lib/seo';
import { JsonLd } from './json-ld';
import { Card } from './ui/card';

const LINKS = [
  'about',
  'privacy',
  'terms',
  'refund',
  'shipping',
  'cancellation',
  'grievance',
  'disclaimer',
] as const;

/** Renders a page's text safely (React text nodes only). */
export function PolicyPage({
  page,
  locale,
  extra,
}: {
  page: PublicPage;
  locale: Locale;
  extra?: React.ReactNode;
}) {
  const t = createTranslator(locale);
  const c = page[locale];
  const path = pageHref(page.slug);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-8">
      <JsonLd
        data={[
          webPageJsonLd({
            type:
              page.slug === 'about'
                ? 'AboutPage'
                : page.slug === 'grievance'
                  ? 'ContactPage'
                  : 'WebPage',
            name: c.title,
            description: pageSummary(c.body) || c.title,
            path,
            locale,
            dateModified: page.updatedAt,
          }),
          breadcrumbJsonLd([
            { name: t('nav.home'), path: '/' },
            { name: c.title, path },
          ]),
        ]}
      />
      <Card className="p-6 sm:p-8" lang={locale}>
        <h1 className="text-2xl font-bold sm:text-3xl">{c.title}</h1>
        {page.updatedAt && (
          <p className="mt-1 text-sm text-text-muted">
            {t('pages.lastUpdated', { date: formatDateIST(page.updatedAt, locale) })}
          </p>
        )}
        <div className="mt-6 flex flex-col gap-4 leading-7">
          {toBlocks(c.body).map((b, i) =>
            b.type === 'h' ? (
              <h2 key={i} className="mt-2 text-lg font-bold">
                {b.text}
              </h2>
            ) : b.type === 'ul' ? (
              <ul key={i} className="list-disc space-y-1 pl-6">
                {b.items.map((x, j) => (
                  <li key={j}>{x}</li>
                ))}
              </ul>
            ) : (
              <p key={i}>{b.text}</p>
            ),
          )}
        </div>
      </Card>
      {extra}
      <nav aria-label={t('pages.policies')} className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {LINKS.filter((s) => s !== page.slug).map((s) => (
          <Link key={s} href={pageHref(s)} className="text-primary hover:underline">
            {t(`pages.${s}`)}
          </Link>
        ))}
      </nav>
    </div>
  );
}
