import type { Metadata } from 'next';
import { createTranslator } from '@nextzen/i18n';
import Link from 'next/link';
import { AddShopLink, Attribution, DirectoryUnavailable } from '@/components/directory/attribution';
import { getDirectoryCities, localName } from '@/lib/directory';
import { getLocale } from '@/lib/locale';
import { buildMetadata } from '@/lib/seo';

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return buildMetadata({
    title: t('directory.title'),
    description: t('directory.chooseIntro'),
    path: '/city',
    locale,
  });
}

export default async function CitiesPage() {
  const locale = await getLocale();
  const t = createTranslator(locale);
  const cities = await getDirectoryCities().catch(() => null);
  if (!cities) return <DirectoryUnavailable locale={locale} />;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
      <header>
        <h1 className="text-2xl font-extrabold sm:text-3xl">{t('directory.chooseCity')}</h1>
        <p className="mt-2 text-text-muted">{t('directory.chooseIntro')}</p>
      </header>
      <ul className="grid gap-3 sm:grid-cols-2">
        {cities.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/city/${c.slug}`}
              className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-6 hover:bg-surface-alt"
            >
              <span className="text-xl font-bold">{localName(c, locale)}</span>
              <span className="text-text-muted">
                {t('directory.placesCount', { total: c.total })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <AddShopLink locale={locale} />
      <Attribution locale={locale} />
    </div>
  );
}
