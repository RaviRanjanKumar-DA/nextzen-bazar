import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { createTranslator } from '@nextzen/i18n';
import { REFRESH_COOKIE } from '@/lib/auth-utils';
import { getLocale } from '@/lib/locale';
import { AccountView } from './account-view';

export async function generateMetadata(): Promise<Metadata> {
  return { title: createTranslator(await getLocale())('account.title') };
}

export default async function AccountPage() {
  if (!(await cookies()).has(REFRESH_COOKIE)) redirect('/login?next=/account');
  return (
    <div className="px-4 py-10 sm:py-16">
      <AccountView />
    </div>
  );
}
