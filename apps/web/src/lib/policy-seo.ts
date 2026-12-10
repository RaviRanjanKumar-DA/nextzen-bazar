import type { Metadata } from 'next';
import { createTranslator, type Locale } from '@nextzen/i18n';
import type { PublicPage } from '@nextzen/shared';
import { pageHref, pageSummary } from './pages';
import { buildMetadata } from './seo';

/** Metadata for About and policy pages: title and description come from the admin's text. */
export function policyMetadata(page: PublicPage | null, locale: Locale): Metadata {
  if (!page) return {};
  const t = createTranslator(locale);
  const c = page[locale];
  return buildMetadata({
    title: c.title,
    description: pageSummary(c.body) || `${c.title} · ${t('app.name')}`,
    keywords: t('seo.pageKeywords', { title: c.title }),
    path: pageHref(page.slug),
    locale,
    type: 'article',
  });
}
