import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { createTranslator } from '@nextzen/i18n';
import { googleFontsUrl } from '@nextzen/ui-tokens';
import { I18nProvider } from '@/components/i18n-provider';
import { JsonLd } from '@/components/json-ld';
import { MaintenanceGate } from '@/components/maintenance-gate';
import { SessionProvider } from '@/components/session-provider';
import { SiteFooter } from '@/components/site-footer';
import { BottomNav, SiteHeader } from '@/components/site-header';
import { CartProvider } from '@/components/cart-provider';
import { CityProvider } from '@/components/city-provider';
import { getCity, liveCities } from '@/lib/city';
import { getSiteInfo } from '@/lib/site';
import { REFRESH_COOKIE } from '@/lib/auth-utils';
import { getLocale } from '@/lib/locale';
import { buildMetadata, organizationJsonLd, SITE_NAME, siteUrl, websiteJsonLd } from '@/lib/seo';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return {
    // Defaults for every page; each page passes its own values through buildMetadata().
    ...buildMetadata({
      description: t('seo.description'),
      keywords: t('seo.keywords'),
      path: '/',
      locale,
    }),
    metadataBase: new URL(siteUrl()),
    title: { default: `${t('app.name')} — ${t('app.tagline')}`, template: `%s · ${t('app.name')}` },
    applicationName: SITE_NAME,
    creator: SITE_NAME,
    publisher: SITE_NAME,
    category: 'shopping',
    formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFFFF' },
    { media: '(prefers-color-scheme: dark)', color: '#140A17' },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const hasSession = (await cookies()).has(REFRESH_COOKIE);
  const site = await getSiteInfo();
  const t = createTranslator(locale);
  return (
    <html lang={locale}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={googleFontsUrl} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <JsonLd
          data={[
            organizationJsonLd(site, t('seo.description')),
            websiteJsonLd(t('seo.description')),
          ]}
        />
        <I18nProvider locale={locale}>
          <SessionProvider hasSession={hasSession}>
            <CityProvider city={await getCity(site)} cities={liveCities(site)}>
              <CartProvider>
                <SiteHeader />
                <main className="flex-1">
                  <MaintenanceGate maintenance={site?.maintenance ?? null}>
                    {children}
                  </MaintenanceGate>
                </main>
                <SiteFooter locale={locale} site={site} />
                <BottomNav />
              </CartProvider>
            </CityProvider>
          </SessionProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
