import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { createTranslator } from '@nextzen/i18n';
import { formatDateIST } from '@nextzen/shared';
import { JsonLd } from '@/components/json-ld';
import { Rating } from '@/components/shop/bits';
import { ProductGrid } from '@/components/shop/product-grid';
import { Card } from '@/components/ui/card';
import { getLocale } from '@/lib/locale';
import { breadcrumbJsonLd, buildMetadata, productJsonLd } from '@/lib/seo';
import { getProduct, getProducts } from '@/lib/shop-api';
import { cityName, fileUrl, productName, shopHref } from '@/lib/shop-utils';
import { BuyBox } from './buy-box';
import { Gallery } from './gallery';

type Props = { params: Promise<{ slug: string }> };
const load = cache(getProduct); // metadata and page share one request

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const [locale, p] = await Promise.all([getLocale(), load(slug)]);
  const t = createTranslator(locale);
  if (!p) return { title: t('errors.notFound'), robots: { index: false } };
  const name = productName(p, locale);
  const city = cityName({ nameEn: p.shop.cityNameEn, nameHi: p.shop.cityNameHi }, locale);
  return buildMetadata({
    title: name,
    description: p.description || t('shop.productDescription', { name, shop: p.shopName, city }),
    keywords: [name, p.brand ?? '', cityName(p.category, locale), city],
    path: `/shop/p/${p.slug}`,
    locale,
  });
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [locale, p] = await Promise.all([getLocale(), load(slug)]);
  if (!p) notFound();
  const t = createTranslator(locale);
  const name = productName(p, locale);
  const category = cityName(p.category, locale);
  const city = cityName({ nameEn: p.shop.cityNameEn, nameHi: p.shop.cityNameHi }, locale);
  const more = await getProducts({ city: p.shop.city, category: p.category.slug, pageSize: '5' });
  const similar = more?.items.filter((i) => i.id !== p.id).slice(0, 4) ?? [];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-6">
      <JsonLd
        data={[
          breadcrumbJsonLd([
            { name: t('nav.shop'), path: '/shop' },
            { name: category, path: shopHref({ category: p.category.slug }) },
            { name, path: `/shop/p/${p.slug}` },
          ]),
          productJsonLd({
            name,
            description: p.description || name,
            path: `/shop/p/${p.slug}`,
            image: p.imageIds.map(fileUrl),
            sku: p.id,
            ...(p.brand ? { brand: p.brand } : {}),
            priceInr: p.pricePaise / 100,
            inStock: p.inStock,
          }),
        ]}
      />
      <nav className="text-sm text-text-muted" aria-label={t('shop.breadcrumb')}>
        <Link href="/shop" className="hover:underline">
          {t('nav.shop')}
        </Link>
        {' › '}
        <Link href={shopHref({ category: p.category.slug })} className="hover:underline">
          {category}
        </Link>
      </nav>

      <div className="grid gap-8 md:grid-cols-2">
        <Gallery ids={p.imageIds} icon={p.icon} name={name} />
        <div className="flex flex-col gap-4">
          <div>
            {p.brand && <p className="font-semibold text-text-muted">{p.brand}</p>}
            <h1 className="text-2xl font-bold sm:text-3xl">{name}</h1>
          </div>
          <Rating t={t} value={p.rating} count={p.ratingCount} />
          <BuyBox variants={p.variants} name={name} city={p.shop.city} shopOpen={p.shop.isOpen} />
          <p>
            {t('shop.soldBy')}{' '}
            <Link
              href={`/shop/store/${p.shop.slug}`}
              className="font-semibold text-primary hover:underline"
            >
              {p.shop.shopName}
            </Link>
            , {city}
          </p>
          <ul className="flex flex-col gap-1 text-sm text-text-muted">
            <li>💵 {t('shop.codLine')}</li>
            <li>🔐 {t('home.trustCodeText')}</li>
          </ul>
          {p.description && (
            <section>
              <h2 className="mb-1 text-lg font-bold">{t('shop.details')}</h2>
              <p className="whitespace-pre-line">{p.description}</p>
            </section>
          )}
        </div>
      </div>

      <section>
        <h2 className="mb-3 text-xl font-bold">{t('shop.reviews')}</h2>
        {p.reviews.length ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {p.reviews.map((r) => (
              <li key={r.id}>
                <Card className="flex h-full flex-col gap-1 p-4">
                  <Rating t={t} value={r.rating} />
                  {r.comment && <p>{r.comment}</p>}
                  <p className="mt-auto text-sm text-text-muted">
                    {r.author || t('shop.customer')} · {t('shop.boughtHere')} ·{' '}
                    {formatDateIST(r.createdAt, locale)}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-text-muted">{t('shop.noReviews')}</p>
        )}
      </section>

      {similar.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl font-bold">{t('shop.similar')}</h2>
          <ProductGrid items={similar} locale={locale} />
        </section>
      )}
    </div>
  );
}
