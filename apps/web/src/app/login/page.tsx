import type { Metadata } from 'next';
import { createTranslator } from '@nextzen/i18n';
import { safeNext } from '@/lib/auth-utils';
import { getLocale } from '@/lib/locale';
import { buildMetadata } from '@/lib/seo';
import { getSiteInfo } from '@/lib/site';
import { LoginForm } from './login-form';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = createTranslator(locale);
  // Not worth ranking, but links on it may be followed.
  return {
    ...buildMetadata({
      title: t('auth.login'),
      description: t('seo.loginDescription'),
      path: '/login',
      locale,
    }),
    robots: { index: false, follow: true },
  };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const site = await getSiteInfo();
  return (
    <div className="px-4 py-10 sm:py-16">
      <LoginForm next={safeNext(next)} loginBy={site?.loginBy} />
    </div>
  );
}
