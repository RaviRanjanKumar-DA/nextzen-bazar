import type { Metadata } from 'next';
import Link from 'next/link';
import { createTranslator } from '@nextzen/i18n';
import { MODULES, SHOP_CATEGORIES, type ProductCard } from '@nextzen/shared';
import { JsonLd } from '@/components/json-ld';
import { ServiceGrid } from '@/components/services/category-grid';
import { ProductGrid } from '@/components/shop/product-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getCity } from '@/lib/city';
import { getLocale } from '@/lib/locale';
import { buildMetadata, serviceListJsonLd, webPageJsonLd } from '@/lib/seo';
import { getServiceCategories } from '@/lib/services-api';
import { getCategories, getProducts } from '@/lib/shop-api';
import { cityName, shopHref } from '@/lib/shop-utils';
import { getSiteInfo } from '@/lib/site';

const SERVICES = [
  ['health', '🩺'],
  ['rental', '🛵'],
  ['travel', '🚌'],
  ['property', '🏠'],
  ['govt', '📄'],
  ['garden', '🌿'],
] as const;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = createTranslator(locale);
  return buildMetadata({
    description: t('seo.homeDescription'),
    shareTitle: `${t('app.name')} — ${t('app.tagline')}`,
    keywords: [t('seo.keywords'), ...MODULES.map((m) => t(`modules.${m}`))],
    path: '/',
    locale,
  });
}

export default async function HomePage() {
  const locale = await getLocale();
  const t = createTranslator(locale);
  const here = await getCity(await getSiteInfo());
  const city = cityName(here, locale);
  const [categories, services, popular, newest] = await Promise.all([
    getCategories(),
    getServiceCategories(here.slug),
    getProducts({ city: here.slug, sort: 'popular', inStock: '1', pageSize: '8' }),
    getProducts({ city: here.slug, sort: 'newest', inStock: '1', pageSize: '8' }),
  ]);
  const rail = (title: string, href: string, items: ProductCard[] | undefined) =>
    items?.length ? (
      <section>
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h2 className="text-2xl font-bold">{title}</h2>
          <Link
            href={href}
            className="font-semibold whitespace-nowrap text-primary hover:underline"
          >
            {t('common.viewAll')}
          </Link>
        </div>
        <ProductGrid items={items} locale={locale} />
      </section>
    ) : null;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-6 sm:py-10">
      <JsonLd
        data={[
          webPageJsonLd({
            type: 'CollectionPage',
            name: `${t('app.name')} — ${t('app.tagline')}`,
            description: t('seo.homeDescription'),
            path: '/',
            locale,
          }),
          serviceListJsonLd(
            t('home.whatDoYouNeed'),
            MODULES.map((m) => t(`modules.${m}`)),
          ),
        ]}
      />
      <section className="rounded-xl bg-primary px-6 py-8 text-on-primary sm:px-10 sm:py-12">
        <p className="font-semibold text-accent">{t('home.heroCity', { city })}</p>
        <h1 className="mt-2 max-w-2xl text-3xl font-extrabold text-balance sm:text-5xl">
          {t('home.heroTitle')}
        </h1>
        <p className="mt-3 max-w-xl opacity-90">{t('home.heroText')}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/shop" className={buttonVariants({ variant: 'accent', size: 'lg' })}>
            {t('home.startShopping')}
          </Link>
          <Link
            href="/sell"
            className="inline-flex min-h-12 items-center rounded-md border border-current px-6 text-lg font-semibold hover:bg-white/10"
          >
            {t('sell.cta')}
          </Link>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-2xl font-bold">{t('shop.categories')}</h2>
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-7">
          {(categories ?? SHOP_CATEGORIES).map((c) => (
            <li key={c.slug}>
              <Link
                href={shopHref({}, { category: c.slug })}
                className="flex h-full flex-col items-center gap-1 rounded-lg bg-surface-alt px-2 py-4 text-center text-sm leading-tight font-semibold transition-shadow hover:shadow-md"
              >
                <span aria-hidden className="text-3xl">
                  {c.icon}
                </span>
                {cityName(c, locale)}
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {!!services?.length && (
        <section>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-2xl font-bold">{t('modules.home_services')}</h2>
            <Link
              href="/services"
              className="font-semibold whitespace-nowrap text-primary hover:underline"
            >
              {t('common.viewAll')}
            </Link>
          </div>
          <ServiceGrid items={services} locale={locale} />
        </section>
      )}

      <section className="rounded-xl bg-surface-alt p-5 sm:p-8">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="text-2xl font-bold">{t('directory.heading', { city })}</h2>
          <Link
            href={`/city/${here.slug}`}
            className="font-semibold whitespace-nowrap text-primary hover:underline"
          >
            {t('common.viewAll')}
          </Link>
        </div>
        <p className="mt-1 text-text-muted">{t('directory.chooseIntro')}</p>
        <form role="search" action={`/city/${here.slug}`} className="mt-4 flex gap-2">
          <Input
            type="search"
            name="q"
            maxLength={80}
            aria-label={t('directory.searchLabel')}
            placeholder={t('directory.placeholder')}
            className="flex-1"
          />
          <Button type="submit">{t('common.search')}</Button>
        </form>
      </section>

      {rail(t('home.popularIn', { city }), '/shop', popular?.items)}
      {(popular?.total ?? 0) > 8 &&
        rail(t('home.newIn', { city }), '/shop?sort=newest', newest?.items)}

      <section>
        <h2 className="mb-1 text-2xl font-bold">{t('home.servicesTitle')}</h2>
        <p className="mb-3 text-text-muted">{t('home.servicesSoon')}</p>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {SERVICES.map(([m, icon]) => (
            <li
              key={m}
              className="flex flex-col items-center gap-1 rounded-lg border border-dashed border-border px-2 py-4 text-center text-sm font-semibold text-text-muted"
            >
              <span aria-hidden className="text-3xl">
                {icon}
              </span>
              {t(`modules.${m}`)}
            </li>
          ))}
        </ul>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        {(['Cod', 'Local', 'Code'] as const).map((k) => (
          <div key={k} className="border-l-4 border-accent pl-4">
            <h3 className="font-bold">{t(`home.trust${k}`)}</h3>
            <p className="text-sm text-text-muted">{t(`home.trust${k}Text`)}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
