// SEO helpers: page metadata (title, description, keywords, Open Graph, Twitter, canonical)
// and schema.org JSON-LD builders. Pure functions (type-only Next.js import), so node:test can run them.
import type { Metadata } from 'next';
import type { Locale } from '@nextzen/i18n';
import { SOCIAL_LINKS, type SiteInfo } from '@nextzen/shared';

export const SITE_NAME = 'NextZen Bazar';

/** Public origin of the website, from WEB_URL (set it to the real https domain in production). */
export const siteUrl = (): string =>
  (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3050').replace(/\/+$/, '');

export const absoluteUrl = (path = '/'): string =>
  path.startsWith('http') ? path : `${siteUrl()}${path.startsWith('/') ? path : `/${path}`}`;

const OG_LOCALE: Record<Locale, string> = { hi: 'hi_IN', en: 'en_IN' };

/** Search snippets are cut near 160 characters: trim on a word boundary. */
export function clip(text: string, max = 160): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, '')}…`;
}

export interface SeoInput {
  /** Page title; the root layout adds " · NextZen Bazar". Omit on the home page. */
  title?: string;
  description: string;
  keywords?: string | string[];
  /** Path of this page, e.g. "/about". Used for the canonical link and og:url. */
  path: string;
  locale: Locale;
  /** Login, account and admin screens: keep them out of search results. */
  noIndex?: boolean;
  type?: 'website' | 'article';
  /** Title for share cards when it should differ from the page title (e.g. the home page). */
  shareTitle?: string;
}

/** Share card made by app/opengraph-image.tsx; set on every page so child routes keep it. */
const OG_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: `${SITE_NAME}: Shop and book services, all in one place`,
};

const toList = (k?: string | string[]) =>
  (Array.isArray(k) ? k : [k ?? ''])
    .flatMap((s) => s.split(','))
    .map((s) => s.trim())
    .filter(Boolean)
    .filter((s, i, a) => a.indexOf(s) === i);

/**
 * Full metadata for one page. Next.js merges metadata shallowly, so every page gets its own
 * complete openGraph/twitter objects.
 */
export function buildMetadata(i: SeoInput): Metadata {
  const description = clip(i.description);
  const shareTitle = i.shareTitle ?? (i.title ? `${i.title} · ${SITE_NAME}` : SITE_NAME);
  const keywords = toList(i.keywords);
  return {
    ...(i.title ? { title: i.title } : {}),
    description,
    ...(keywords.length ? { keywords } : {}),
    alternates: { canonical: i.path },
    robots: i.noIndex
      ? { index: false, follow: false, googleBot: { index: false, follow: false } }
      : {
          index: true,
          follow: true,
          googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
        },
    openGraph: {
      type: i.type ?? 'website',
      siteName: SITE_NAME,
      title: shareTitle,
      description,
      url: i.path,
      locale: OG_LOCALE[i.locale],
      alternateLocale: OG_LOCALE[i.locale === 'hi' ? 'en' : 'hi'],
      images: [OG_IMAGE],
    },
    twitter: { card: 'summary_large_image', title: shareTitle, description, images: [OG_IMAGE] },
  };
}

// ───────────── schema.org JSON-LD ─────────────

export type JsonLdObject = Record<string, unknown>;
const ORG_ID = () => `${siteUrl()}/#organization`;
const SITE_ID = () => `${siteUrl()}/#website`;

/** Organization: name, logo, contact and social profiles from the admin's Contact settings. */
export function organizationJsonLd(site: SiteInfo | null, description: string): JsonLdObject {
  const c = site?.contact;
  const sameAs = c
    ? [
        ...SOCIAL_LINKS.map((s) => c[s.key]).filter((u): u is string => !!u),
        ...(c.others ?? []).map((o) => o.url),
      ]
    : [];
  const phone = c?.phone || site?.legal.grievance.phone;
  return {
    '@type': 'Organization',
    '@id': ORG_ID(),
    name: site?.name || SITE_NAME,
    url: absoluteUrl('/'),
    logo: absoluteUrl(site?.logoUrl?.startsWith('http') ? site.logoUrl : '/brand/logo.png'),
    description,
    ...(site?.legal.legalName ? { legalName: site.legal.legalName } : {}),
    ...(sameAs.length ? { sameAs } : {}),
    ...(c?.email ? { email: c.email } : {}),
    ...(phone ? { telephone: phone } : {}),
    ...(c?.address || site?.legal.address
      ? {
          address: {
            '@type': 'PostalAddress',
            streetAddress: c?.address || site?.legal.address,
            addressRegion: 'Bihar',
            addressCountry: 'IN',
          },
        }
      : {}),
    ...(phone || c?.email
      ? {
          contactPoint: {
            '@type': 'ContactPoint',
            contactType: 'customer support',
            areaServed: 'IN',
            availableLanguage: ['Hindi', 'English'],
            ...(phone ? { telephone: phone } : {}),
            ...(c?.email ? { email: c.email } : {}),
          },
        }
      : {}),
  };
}

export function websiteJsonLd(description: string): JsonLdObject {
  return {
    '@type': 'WebSite',
    '@id': SITE_ID(),
    name: SITE_NAME,
    url: absoluteUrl('/'),
    description,
    inLanguage: ['hi-IN', 'en-IN'],
    publisher: { '@id': ORG_ID() },
  };
}

/** WebPage (or AboutPage etc.) tied to the site and organization. */
export function webPageJsonLd(p: {
  type?: 'WebPage' | 'AboutPage' | 'ContactPage' | 'CollectionPage';
  name: string;
  description: string;
  path: string;
  locale: Locale;
  dateModified?: string | null;
}): JsonLdObject {
  return {
    '@type': p.type ?? 'WebPage',
    '@id': `${absoluteUrl(p.path)}#webpage`,
    name: p.name,
    description: clip(p.description),
    url: absoluteUrl(p.path),
    inLanguage: p.locale === 'hi' ? 'hi-IN' : 'en-IN',
    isPartOf: { '@id': SITE_ID() },
    publisher: { '@id': ORG_ID() },
    ...(p.dateModified ? { dateModified: p.dateModified } : {}),
  };
}

/** Breadcrumb trail, first item usually Home ("/"). */
export function breadcrumbJsonLd(items: { name: string; path: string }[]): JsonLdObject {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: absoluteUrl(it.path),
    })),
  };
}

/** Services offered (home page). Ready for real service/product pages later. */
export function serviceListJsonLd(name: string, services: string[]): JsonLdObject {
  return {
    '@type': 'ItemList',
    name,
    itemListElement: services.map((s, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      item: {
        '@type': 'Service',
        name: s,
        provider: { '@id': ORG_ID() },
        areaServed: { '@type': 'State', name: 'Bihar' },
      },
    })),
  };
}

/** Product schema for shop pages (when product pages arrive). Price in rupees. */
export function productJsonLd(p: {
  name: string;
  description: string;
  path: string;
  image?: string[];
  sku?: string;
  brand?: string;
  priceInr?: number;
  inStock?: boolean;
}): JsonLdObject {
  return {
    '@type': 'Product',
    name: p.name,
    description: clip(p.description, 300),
    url: absoluteUrl(p.path),
    ...(p.image?.length ? { image: p.image.map((u) => absoluteUrl(u)) } : {}),
    ...(p.sku ? { sku: p.sku } : {}),
    ...(p.brand ? { brand: { '@type': 'Brand', name: p.brand } } : {}),
    ...(p.priceInr !== undefined
      ? {
          offers: {
            '@type': 'Offer',
            price: p.priceInr.toFixed(2),
            priceCurrency: 'INR',
            url: absoluteUrl(p.path),
            availability: `https://schema.org/${p.inStock === false ? 'OutOfStock' : 'InStock'}`,
          },
        }
      : {}),
  };
}

/** One <script type="application/ld+json"> body; "<" escaped so text can never close the tag. */
export function serializeJsonLd(nodes: JsonLdObject | JsonLdObject[]): string {
  const graph = Array.isArray(nodes) ? nodes : [nodes];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(
    /</g,
    '\\u003c',
  );
}
