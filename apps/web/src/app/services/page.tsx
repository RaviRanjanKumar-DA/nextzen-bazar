import type { Metadata } from 'next';
import Link from 'next/link';
import { createTranslator } from '@nextzen/i18n';
import { ServiceGrid } from '@/components/services/category-grid';
import { EmptyState } from '@/components/shop/bits';
import { getCity } from '@/lib/city';
import { getLocale } from '@/lib/locale';
import { buildMetadata } from '@/lib/seo';
import { getServiceCategories } from '@/lib/services-api';
import { cityName } from '@/lib/shop-utils';
import { getSiteInfo } from '@/lib/site';

async function load() {
  const [locale, site] = await Promise.all([getLocale(), getSiteInfo()]);
  const here = await getCity(site);
  return { locale, t: createTranslator(locale), here, city: cityName(here, locale) };
}

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t, city } = await load();
  return buildMetadata({
    title: t('services.title', { city }),
    description: t('services.intro'),
    path: '/services',
    locale,
  });
}

export default async function ServicesPage() {
  const { locale, t, here, city } = await load();
  const items = await getServiceCategories(here.slug);
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-6">
      <header>
        <h1 className="text-2xl font-bold sm:text-3xl">{t('services.title', { city })}</h1>
        <p className="mt-1 max-w-2xl text-text-muted">{t('services.intro')}</p>
      </header>
      {items?.length ? (
        <ServiceGrid items={items} locale={locale} />
      ) : (
        <EmptyState
          icon="🛠️"
          title={t('services.off')}
          text={items ? undefined : t('services.offText')}
        />
      )}
      <section className="grid gap-4 sm:grid-cols-3">
        {([1, 2, 3] as const).map((n) => (
          <div key={n} className="border-l-4 border-accent pl-4">
            <h2 className="font-bold">{t(`services.how${n}`)}</h2>
            <p className="text-sm text-text-muted">{t(`services.how${n}Text`)}</p>
          </div>
        ))}
      </section>
      <Link href="/work" className="self-start font-semibold text-primary hover:underline">
        {t('work.cta')} →
      </Link>
    </div>
  );
}
