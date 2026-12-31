'use client';

import type { VariantView } from '@nextzen/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useCart } from '@/components/cart-provider';
import { useCity } from '@/components/city-provider';
import { useI18n } from '@/components/i18n-provider';
import { Price } from '@/components/shop/bits';
import { QtyButton } from '@/components/shop/qty-button';
import { Button, buttonVariants } from '@/components/ui/button';
import { cityName } from '@/lib/shop-utils';
import { cn } from '@/lib/utils';

export function BuyBox({
  variants,
  name,
  city: soldIn,
  shopOpen,
}: {
  variants: VariantView[];
  name: string;
  city: string;
  shopOpen: boolean;
}) {
  const { t, locale } = useI18n();
  const { city, cities, setCity } = useCity();
  const { qtyOf } = useCart();
  const [id, setId] = useState((variants.find((v) => v.available) ?? variants[0]!).id);
  const v = variants.find((x) => x.id === id) ?? variants[0]!;
  const other = city.slug !== soldIn ? cities.find((c) => c.slug === soldIn) : undefined;
  const warn = 'font-semibold text-danger';

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Price t={t} pricePaise={v.pricePaise} mrpPaise={v.mrpPaise} large />
        <p className="text-sm text-text-muted">{t('shop.taxIncluded')}</p>
      </div>
      {variants.length > 1 ? (
        <fieldset>
          <legend className="mb-2 font-semibold">{t('shop.chooseOption')}</legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((x) => (
              <label
                key={x.id}
                className={cn(
                  'cursor-pointer rounded-md border px-4 py-2 font-semibold has-focus-visible:outline-2',
                  x.id === id ? 'border-primary bg-surface-alt text-primary' : 'border-border',
                  !x.available && 'text-text-muted line-through',
                )}
              >
                <input
                  type="radio"
                  name="variant"
                  className="sr-only"
                  checked={x.id === id}
                  onChange={() => setId(x.id)}
                />
                {x.label}
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="font-semibold">{v.label}</p>
      )}

      {other ? (
        <div className="flex flex-col items-start gap-2">
          <p className={warn}>{t('shop.onlyIn', { city: cityName(other, locale) })}</p>
          <Button variant="outline" onClick={() => setCity(other.slug)}>
            {t('shop.switchTo', { city: cityName(other, locale) })}
          </Button>
        </div>
      ) : !v.available ? (
        <p className={warn}>{t('shop.outOfStock')}</p>
      ) : (
        <>
          {!shopOpen && <p className={warn}>{t('shop.shopClosed')}</p>}
          {v.available <= 5 && <p className={warn}>{t('shop.onlyLeft', { count: v.available })}</p>}
          <div className="flex max-w-md gap-3">
            <div className="flex-1">
              <QtyButton variantId={v.id} name={`${name} ${v.label}`} max={v.available} large />
            </div>
            {qtyOf(v.id) > 0 && (
              <Link href="/cart" className={cn(buttonVariants({ size: 'lg' }), 'flex-1')}>
                {t('shop.goToCart')}
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  );
}
