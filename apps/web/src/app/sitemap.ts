import type { MetadataRoute } from 'next';
import { LAUNCH_CITIES, PAGE_SLUGS } from '@nextzen/shared';
import { getDirectoryCities, getDirectorySummary } from '@/lib/directory';
import { pageHref } from '@/lib/pages';
import { absoluteUrl } from '@/lib/seo';
import { getShopSitemap } from '@/lib/shop-api';
import { getServiceCategories } from '@/lib/services-api';
import { getPage } from '@/lib/site';

/** City directory pages: each city and each of its categories. Empty if the API is down. */
async function directoryUrls(): Promise<string[]> {
  try {
    const cities = (await getDirectoryCities()) ?? [];
    const summaries = await Promise.all(cities.map((c) => getDirectorySummary(c.slug)));
    return [
      '/city/add',
      ...summaries.flatMap((s) =>
        s ? [`/city/${s.slug}`, ...s.categories.map((c) => `/city/${s.slug}/${c.slug}`)] : [],
      ),
    ];
  } catch {
    return [];
  }
}

/** /sitemap.xml — home, shop, products, stores, the city directory and every About/policy page. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = await Promise.all(
    PAGE_SLUGS.map(async (slug) => ({ slug, page: await getPage(slug) })),
  );
  const shop = await getShopSitemap();
  const services = (await getServiceCategories(LAUNCH_CITIES[0].slug)) ?? [];
  const links = (path: string, rows: { slug: string; updatedAt: string }[] = []) =>
    rows.map((r) => ({
      url: absoluteUrl(`${path}/${r.slug}`),
      lastModified: new Date(r.updatedAt),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }));
  return [
    { url: absoluteUrl('/'), lastModified: new Date(), changeFrequency: 'daily', priority: 1 },
    { url: absoluteUrl('/shop'), changeFrequency: 'daily', priority: 0.9 },
    ...['/services', ...services.map((c) => `/services/${c.slug}`)].map((path) => ({
      url: absoluteUrl(path),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    })),
    { url: absoluteUrl('/work'), changeFrequency: 'monthly', priority: 0.6 },
    { url: absoluteUrl('/sell'), changeFrequency: 'monthly', priority: 0.6 },
    ...links('/shop/p', shop?.products),
    ...links('/shop/store', shop?.shops),
    ...(await directoryUrls()).map((path) => ({
      url: absoluteUrl(path),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    })),
    ...pages.map(({ slug, page }) => ({
      url: absoluteUrl(pageHref(slug)),
      ...(page?.updatedAt ? { lastModified: new Date(page.updatedAt) } : {}),
      changeFrequency: 'monthly' as const,
      priority: slug === 'about' ? 0.8 : 0.4,
    })),
  ];
}
