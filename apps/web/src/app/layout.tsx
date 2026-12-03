import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import { createTranslator } from '@nextzen/i18n';
import { LEGAL_NAME, SUPPORT_PHONE } from '@nextzen/shared';
import { googleFontsUrl } from '@nextzen/ui-tokens';
import { I18nProvider } from '@/components/i18n-provider';
import { SessionProvider } from '@/components/session-provider';
import { SiteHeader } from '@/components/site-header';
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
    { media: '(prefers-color-scheme: dark)', color: '#16080E' },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const hasSession = (await cookies()).has(REFRESH_COOKIE);
  const t = createTranslator(locale);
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
            <main className="flex-1">{children}</main>
            <footer className="border-t border-border bg-surface-alt">
              <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-6 text-sm text-text-muted sm:flex-row sm:justify-between">
                <a href={`tel:+91${SUPPORT_PHONE}`} className="hover:text-text">
                  {t('support.callUs', { phone: SUPPORT_PHONE })}
                </a>
                <span>
                  {t('support.rights', { year: new Date().getFullYear(), owner: LEGAL_NAME })}
                </span>
              </div>
            </footer>
          </SessionProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
