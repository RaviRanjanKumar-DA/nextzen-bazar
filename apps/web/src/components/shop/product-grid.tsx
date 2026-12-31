import Link from 'next/link';
import { createTranslator, type Locale } from '@nextzen/i18n';
import type { ProductCard } from '@nextzen/shared';
import { buttonVariants } from '@/components/ui/button';
import { productName } from '@/lib/shop-utils';
import { cn } from '@/lib/utils';
import { Price, ProductImage, Rating } from './bits';
import { QtyButton } from './qty-button';

export function ProductGrid({
  items,
  locale,
  hideShop,
}: {
  items: ProductCard[];
  locale: Locale;
  hideShop?: boolean;
}) {
  const t = createTranslator(locale);
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((p) => {
        const name = productName(p, locale);
        return (
          <li
            key={p.id}
            className="relative flex flex-col gap-2 rounded-lg border border-border bg-surface p-3 transition-shadow hover:shadow-md"
          >
            <ProductImage
              id={p.imageId}
              icon={p.icon}
              alt=""
              className={cn('text-3xl', !p.inStock && 'opacity-50')}
            />
            <div className="flex flex-1 flex-col gap-1">
              <Link
                href={`/shop/p/${p.slug}`}
                className="line-clamp-2 leading-snug font-semibold after:absolute after:inset-0"
              >
                {name}
              </Link>
              <span className="text-sm text-text-muted">
                {p.variantLabel}
                {!hideShop && ` · ${p.shopName}`}
              </span>
              <Rating t={t} value={p.rating} count={p.ratingCount} />
              <span className="mt-auto">
                <Price t={t} pricePaise={p.pricePaise} mrpPaise={p.mrpPaise} />
              </span>
            </div>
            <div className="relative z-1">
              {!p.inStock ? (
                <span className="flex min-h-9 items-center justify-center text-sm font-semibold text-danger">
                  {t('shop.outOfStock')}
                </span>
              ) : p.variantCount > 1 ? (
                <Link
                  href={`/shop/p/${p.slug}`}
                  className={cn(buttonVariants({ variant: 'outline', size: 'sm', block: true }))}
                >
                  {t('shop.options', { count: p.variantCount })}
                </Link>
              ) : (
                <QtyButton variantId={p.variantId} name={name} />
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
