import type { Metadata } from 'next';
import Link from 'next/link';
import { createTranslator } from '@nextzen/i18n';
import { PRODUCT_SORTS } from '@nextzen/shared';
import { EmptyState } from '@/components/shop/bits';
import { ProductGrid } from '@/components/shop/product-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { controlClass, Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { getCity } from '@/lib/city';
import { getLocale } from '@/lib/locale';
import { buildMetadata } from '@/lib/seo';
import { getCategories, getProducts } from '@/lib/shop-api';
import { cityName, readShopParams, shopHref } from '@/lib/shop-utils';
import { getSiteInfo } from '@/lib/site';
import { cn } from '@/lib/utils';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function heading(searchParams: Props['searchParams']) {
  const [locale, raw, categories, site] = await Promise.all([
    getLocale(),
    searchParams,
    getCategories(),
    getSiteInfo(),
  ]);
  const t = createTranslator(locale);
  const p = readShopParams(raw);
  const here = await getCity(site);
  const city = cityName(here, locale);
  const category = categories?.find((c) => c.slug === p.category);
  const title = p.q
    ? t('shop.resultsFor', { q: p.q })
    : category
      ? t('shop.categoryIn', { category: cityName(category, locale), city })
      : t('shop.allIn', { city });
  return { locale, t, p, here, city, categories: categories ?? [], category, title };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { locale, t, p, city, title } = await heading(searchParams);
  return buildMetadata({
    title,
    description: t('shop.listDescription', { title, city }),
    path: shopHref({ category: p.category }),
    locale,
    noIndex: Boolean(p.q),
  });
}

export default async function ShopPage({ searchParams }: Props) {
  const { locale, t, p, here, city, categories, title } = await heading(searchParams);
  const list = await getProducts({ ...p, city: here.slug });
  const pages = list ? Math.ceil(list.total / list.pageSize) : 0;
  const filtered = Boolean(
    p.q || p.category || p.minRupees || p.maxRupees || p.rating || p.inStock,
  );
  const pill = (on: boolean) =>
    cn(
      'inline-flex min-h-9 items-center gap-1 rounded-full border px-3 text-sm font-semibold whitespace-nowrap',
      on ? 'border-primary bg-primary text-on-primary' : 'border-border hover:bg-surface-alt',
    );

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
      <nav aria-label={t('shop.categories')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <Link href={shopHref(p, { category: undefined })} className={pill(!p.category)}>
          {t('shop.all')}
        </Link>
        {categories.map((c) => (
          <Link
            key={c.slug}
            href={shopHref(p, { category: c.slug })}
            aria-current={p.category === c.slug ? 'page' : undefined}
            className={pill(p.category === c.slug)}
          >
            <span aria-hidden>{c.icon}</span> {cityName(c, locale)}
          </Link>
        ))}
      </nav>

      <div>
        <h1 className="text-2xl font-bold">{title}</h1>
        {list && list.total > 0 && (
          <p className="text-text-muted">
            {list.fuzzy ? t('shop.fuzzy') : t('shop.found', { count: list.total })}
          </p>
        )}
      </div>

      <details className="rounded-lg border border-border bg-surface">
        <summary className="cursor-pointer px-4 py-3 font-semibold">{t('shop.filters')}</summary>
        <form
          action="/shop"
          className="grid gap-3 px-4 pb-4 sm:grid-cols-3 lg:grid-cols-6 lg:items-end"
        >
          {p.q && <input type="hidden" name="q" value={p.q} />}
          {p.category && <input type="hidden" name="category" value={p.category} />}
          <Field label={t('shop.sort')}>
            <select name="sort" defaultValue={p.sort ?? 'popular'} className={controlClass}>
              {PRODUCT_SORTS.map((s) => (
                <option key={s} value={s}>
                  {t(`shop.sort_${s}`)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={t('shop.minPrice')}>
            <Input name="minRupees" type="number" min={0} defaultValue={p.minRupees} />
          </Field>
          <Field label={t('shop.maxPrice')}>
            <Input name="maxRupees" type="number" min={0} defaultValue={p.maxRupees} />
          </Field>
          <Field label={t('shop.rating')}>
            <select name="rating" defaultValue={p.rating ?? ''} className={controlClass}>
              <option value="">{t('shop.anyRating')}</option>
              {[4, 3, 2].map((n) => (
                <option key={n} value={n}>
                  {t('shop.ratingUp', { rating: n })}
                </option>
              ))}
            </select>
          </Field>
          <label className="flex min-h-11 items-center gap-2 font-semibold">
            <input
              type="checkbox"
              name="inStock"
              value="1"
              defaultChecked={p.inStock === '1'}
              className="size-5"
            />
            {t('shop.inStockOnly')}
          </label>
          <Button>{t('shop.apply')}</Button>
        </form>
      </details>

      {list?.items.length ? (
        <ProductGrid items={list.items} locale={locale} />
      ) : (
        <EmptyState
          icon={list ? '🔍' : '🛍️'}
          title={
            !list ? t('shop.offline') : filtered ? t('shop.noneFound') : t('shop.noneYet', { city })
          }
          text={
            !list
              ? t('shop.offlineText')
              : filtered
                ? t('shop.noneFoundText')
                : t('shop.noneYetText')
          }
        >
          {filtered && list ? (
            <Link href="/shop" className={buttonVariants({ variant: 'outline' })}>
              {t('shop.clearFilters')}
            </Link>
          ) : (
            <Link href="/sell" className={buttonVariants({})}>
              {t('sell.cta')}
            </Link>
          )}
        </EmptyState>
      )}

      {list && pages > 1 && (
        <nav className="flex items-center justify-center gap-3" aria-label={t('shop.pages')}>
          {list.page > 1 && (
            <Link
              rel="prev"
              href={shopHref(p, { page: String(list.page - 1) })}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {t('admin.prev')}
            </Link>
          )}
          <span className="text-sm text-text-muted">
            {t('admin.pageOf', { page: list.page, pages })}
          </span>
          {list.page < pages && (
            <Link
              rel="next"
              href={shopHref(p, { page: String(list.page + 1) })}
              className={buttonVariants({ variant: 'outline', size: 'sm' })}
            >
              {t('admin.next')}
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
