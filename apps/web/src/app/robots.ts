import type { MetadataRoute } from 'next';
import { absoluteUrl, siteUrl } from '@/lib/seo';

/** /robots.txt — public pages open to crawlers; account, admin and API routes are not. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/admin',
        '/account',
        '/api/',
        '/cart',
        '/checkout',
        '/alerts',
        '/orders',
        '/bookings',
        '/vendor',
        '/provider',
      ],
    },
    sitemap: absoluteUrl('/sitemap.xml'),
    host: siteUrl(),
  };
}
