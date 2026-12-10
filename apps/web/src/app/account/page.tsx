import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createTranslator } from '@nextzen/i18n';
import { REFRESH_COOKIE } from '@/lib/auth-utils';
import { getLocale } from '@/lib/locale';
import { buildMetadata } from '@/lib/seo';
import { AccountView } from './account-view';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return buildMetadata({
    title: t('account.title'),
    description: t('seo.accountDescription'),
    path: '/account',
    locale,
    noIndex: true,
  });
}

export default async function AccountPage() {
  if (!(await cookies()).has(REFRESH_COOKIE)) redirect('/login?next=/account');
  return (
    <div className="px-4 py-10 sm:py-16">
      <AccountView />
    </div>
  );
}
