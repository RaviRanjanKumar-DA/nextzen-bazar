import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { createTranslator } from '@nextzen/i18n';
import { googleFontsUrl } from '@nextzen/ui-tokens';
import { I18nProvider } from '@/components/i18n-provider';
import { MaintenanceGate } from '@/components/maintenance-gate';
import { SessionProvider } from '@/components/session-provider';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { getSiteInfo } from '@/lib/site';
import { REFRESH_COOKIE } from '@/lib/auth-utils';
import { getLocale } from '@/lib/locale';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = createTranslator(await getLocale());
  return {
    title: { default: `${t('app.name')} — ${t('app.tagline')}`, template: `%s · ${t('app.name')}` },
    description: t('app.tagline'),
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
  return (
    <html lang={locale}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href={googleFontsUrl} />
      </head>
      <body className="flex min-h-dvh flex-col">
        <I18nProvider locale={locale}>
          <SessionProvider hasSession={hasSession}>
            <SiteHeader />
            <main className="flex-1">
              <MaintenanceGate maintenance={site?.maintenance ?? null}>{children}</MaintenanceGate>
            </main>
            <SiteFooter locale={locale} site={site} />
          </SessionProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
