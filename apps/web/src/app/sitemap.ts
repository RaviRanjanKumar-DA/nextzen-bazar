import type { MetadataRoute } from 'next';
import { PAGE_SLUGS } from '@nextzen/shared';
import { pageHref } from '@/lib/pages';
import { absoluteUrl } from '@/lib/seo';
import { getPage } from '@/lib/site';

/** /sitemap.xml — home and every About/policy page, with the date the admin last edited it. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = await Promise.all(
    PAGE_SLUGS.map(async (slug) => ({ slug, page: await getPage(slug) })),
  );
  return [
    { url: absoluteUrl('/'), lastModified: new Date(), changeFrequency: 'daily', priority: 1 },
    ...pages.map(({ slug, page }) => ({
      url: absoluteUrl(pageHref(slug)),
      ...(page?.updatedAt ? { lastModified: new Date(page.updatedAt) } : {}),
      changeFrequency: 'monthly' as const,
      priority: slug === 'about' ? 0.8 : 0.4,
    })),
  ];
}
