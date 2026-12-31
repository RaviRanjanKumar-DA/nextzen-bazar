import type { Metadata } from 'next';
import { createTranslator } from '@nextzen/i18n';
import Link from 'next/link';
import { getLocale } from '@/lib/locale';
import { buildMetadata } from '@/lib/seo';
import { MyListings } from './my-listings';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return buildMetadata({
    title: t('directory.addTitle'),
    description: t('directory.addIntro'),
    path: '/city/add',
    locale,
  });
}

export default async function AddShopPage() {
  const t = createTranslator(await getLocale());
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 px-4 py-8">
      <header>
        <h1 className="text-2xl font-extrabold text-balance sm:text-3xl">
          {t('directory.addTitle')}
        </h1>
        <p className="mt-2 text-text-muted">{t('directory.addIntro')}</p>
        <p className="mt-2 text-sm">
          <Link href="/sell" className="text-primary underline underline-offset-4">
            {t('directory.addNotSelling')}
          </Link>
        </p>
      </header>
      <MyListings />
    </div>
  );
}
