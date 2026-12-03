import type { Metadata } from 'next';
import { createTranslator } from '@nextzen/i18n';
import { safeNext } from '@/lib/auth-utils';
import { getLocale } from '@/lib/locale';
import { LoginForm } from './login-form';

export async function generateMetadata(): Promise<Metadata> {
  return { title: createTranslator(await getLocale())('auth.login') };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  return (
    <div className="px-4 py-10 sm:py-16">
      <LoginForm next={safeNext(next)} />
    </div>
  );
}
