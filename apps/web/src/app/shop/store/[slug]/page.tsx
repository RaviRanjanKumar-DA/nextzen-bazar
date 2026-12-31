import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import Link from 'next/link';
import { createTranslator } from '@nextzen/i18n';
import { formatDateIST } from '@nextzen/shared';
import { EmptyState } from '@/components/shop/bits';
import { ProductGrid } from '@/components/shop/product-grid';
import { buttonVariants } from '@/components/ui/button';
import { getLocale } from '@/lib/locale';
import { buildMetadata } from '@/lib/seo';
import { getProducts, getShop } from '@/lib/shop-api';
import { cityName } from '@/lib/shop-utils';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};
const load = cache(getShop);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [locale, s] = await Promise.all([getLocale(), load(slug)]);
  const t = createTranslator(locale);
  if (!s) return { title: t('errors.notFound'), robots: { index: false } };
  const city = cityName({ nameEn: s.cityNameEn, nameHi: s.cityNameHi }, locale);
  return buildMetadata({
    title: `${s.shopName}, ${city}`,
    description: s.description || t('shop.storeDescription', { shop: s.shopName, city }),
    path: `/shop/store/${s.slug}`,
    locale,
  });
}

export default async function StorePage({ params, searchParams }: Props) {
  const [{ slug }, { page }, locale] = await Promise.all([params, searchParams, getLocale()]);
  const s = await load(slug);
  if (!s) notFound();
  const t = createTranslator(locale);
  const list = await getProducts({
    city: s.city,
    shop: s.slug,
    page: typeof page === 'string' ? page : undefined,
  });
  const pages = list ? Math.ceil(list.total / list.pageSize) : 0;
  const facts = [
    `${s.addressLine}, ${cityName({ nameEn: s.cityNameEn, nameHi: s.cityNameHi }, locale)} ${s.pincode}`,
    s.gstin && `GSTIN ${s.gstin}`,
    s.fssai && `FSSAI ${s.fssai}`,
    t('shop.since', { date: formatDateIST(s.since, locale) }),
  ].filter(Boolean);
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-6">
      <header className="rounded-lg bg-surface-alt p-6">
        <h1 className="text-2xl font-bold">{s.shopName}</h1>
        {s.description && <p className="mt-1">{s.description}</p>}
        <p className="mt-2 text-sm text-text-muted">{facts.join(' · ')}</p>
        {!s.isOpen && <p className="mt-2 font-semibold text-danger">{t('shop.shopClosed')}</p>}
      </header>
      {list?.items.length ? (
        <ProductGrid items={list.items} locale={locale} hideShop />
      ) : (
        <EmptyState icon="🛍️" title={t('shop.noneFound')} />
      )}
      {list && pages > 1 && (
        <nav className="flex justify-center gap-2" aria-label={t('shop.pages')}>
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <Link
              key={n}
              href={`/shop/store/${s.slug}?page=${n}`}
              aria-current={n === list.page ? 'page' : undefined}
              className={buttonVariants({
                size: 'sm',
                variant: n === list.page ? 'primary' : 'outline',
              })}
            >
              {n}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
