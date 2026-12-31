import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { createTranslator } from '@nextzen/i18n';
import { formatDateIST } from '@nextzen/shared';
import { JsonLd } from '@/components/json-ld';
import { EmptyState, Rating } from '@/components/shop/bits';
import { getCity } from '@/lib/city';
import { getLocale } from '@/lib/locale';
import { breadcrumbJsonLd, buildMetadata } from '@/lib/seo';
import { getServiceCategories, getServiceCategory } from '@/lib/services-api';
import { cityName } from '@/lib/shop-utils';
import { getSiteInfo } from '@/lib/site';
import { PriceList } from './price-list';

type Props = { params: Promise<{ slug: string }> };

const load = cache(async (slug: string) => {
  const [locale, site] = await Promise.all([getLocale(), getSiteInfo()]);
  const here = await getCity(site);
  const c = await getServiceCategory(slug, here.slug);
  return { locale, t: createTranslator(locale), here, city: cityName(here, locale), c };
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, t, city, c } = await load((await params).slug);
  if (!c) return { title: t('errors.notFound'), robots: { index: false } };
  const category = cityName(c, locale);
  return buildMetadata({
    title: t('shop.categoryIn', { category, city }),
    description: t('services.seo', { category, city }),
    path: `/services/${c.slug}`,
    locale,
  });
}

export default async function ServiceCategoryPage({ params }: Props) {
  const { locale, t, here, city, c } = await load((await params).slug);
  // Not found, or the API is down or the city has no home services: say which.
  if (!c) {
    const all = await getServiceCategories(here.slug);
    if (all?.length) notFound();
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        <EmptyState
          icon="🛠️"
          title={t('services.off')}
          text={all ? undefined : t('services.offText')}
        />
      </div>
    );
  }
  const name = cityName(c, locale);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: t('nav.home'), path: '/' },
          { name: t('nav.services'), path: '/services' },
          { name, path: `/services/${c.slug}` },
        ])}
      />
      <Link href="/services" className="self-start font-semibold text-primary hover:underline">
        ← {t('services.all')}
      </Link>
      <header className="flex items-center gap-4">
        <span aria-hidden className="text-5xl">
          {c.icon}
        </span>
        <div>
          <h1 className="text-2xl font-bold">{t('shop.categoryIn', { category: name, city })}</h1>
          <Rating t={t} value={c.rating} count={c.ratingCount} />
        </div>
      </header>
      {!c.workers && (
        <div className="rounded-lg border-l-4 border-accent bg-surface-alt p-4">
          <p className="font-bold">{t('services.noWorkers', { city })}</p>
          <p className="text-sm text-text-muted">{t('services.noWorkersText')}</p>
        </div>
      )}
      <PriceList slug={c.slug} services={c.services} canBook={c.workers > 0} />
      <section>
        <h2 className="mb-2 text-lg font-bold">{t('services.reviews')}</h2>
        {c.reviews.length ? (
          <ul className="flex flex-col gap-3">
            {c.reviews.map((r) => (
              <li key={r.id} className="border-b border-border pb-3">
                <p className="flex items-center gap-2 text-sm">
                  <Rating t={t} value={r.rating} />
                  <span className="font-semibold">{r.author || t('shop.customer')}</span>
                  <span className="text-text-muted">{formatDateIST(r.createdAt, locale)}</span>
                </p>
                {r.comment && <p className="mt-1">{r.comment}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-text-muted">{t('services.noReviews')}</p>
        )}
      </section>
    </div>
  );
}
