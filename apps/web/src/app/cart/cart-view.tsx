'use client';

import type { CartProblem, CartQuote, QuoteLine } from '@nextzen/shared';
import { formatINR } from '@nextzen/shared';
import type { MessageKey } from '@nextzen/i18n';
import Link from 'next/link';
import { useCart } from '@/components/cart-provider';
import { useCity } from '@/components/city-provider';
import { useI18n } from '@/components/i18n-provider';
import { EmptyState, Price, ProductImage } from '@/components/shop/bits';
import { QtyButton } from '@/components/shop/qty-button';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { productName } from '@/lib/shop-utils';
import { cn } from '@/lib/utils';
import { useQuote } from './use-quote';

const PROBLEM: Record<CartProblem, MessageKey> = {
  unavailable: 'cart.unavailable',
  other_city: 'cart.otherCity',
  shop_closed: 'shop.shopClosed',
  out_of_stock: 'shop.outOfStock',
  low_stock: 'cart.lowStock',
};

export function Totals({ quote }: { quote: CartQuote }) {
  const { t } = useI18n();
  const saved = quote.mrpPaise - quote.subtotalPaise;
  const row = 'flex justify-between gap-4';
  return (
    <dl className="flex flex-col gap-2">
      <div className={row}>
        <dt>{t('cart.items')}</dt>
        <dd>{formatINR(quote.subtotalPaise)}</dd>
      </div>
      <div className={row}>
        <dt>{t('cart.delivery')}</dt>
        <dd className={quote.deliveryPaise ? '' : 'font-semibold text-success'}>
          {quote.deliveryPaise ? formatINR(quote.deliveryPaise) : t('cart.free')}
        </dd>
      </div>
      {quote.discountPaise > 0 && (
        <div className={cn(row, 'font-semibold text-success')}>
          <dt>{t('coupon.discount', { code: quote.coupon?.code ?? '' })}</dt>
          <dd>− {formatINR(quote.discountPaise)}</dd>
        </div>
      )}
      <div className={cn(row, 'border-t border-border pt-2 text-xl font-bold')}>
        <dt>{t('cart.total')}</dt>
        <dd>{formatINR(quote.totalPaise)}</dd>
      </div>
      {saved > 0 && (
        <p className="text-sm font-semibold text-success">
          {t('cart.youSave', { amount: formatINR(saved) })}
        </p>
      )}
    </dl>
  );
}

function Line({ l }: { l: QuoteLine }) {
  const { t, locale } = useI18n();
  const { setQty, remove } = useCart();
  const name = productName(l, locale);
  return (
    <li className="flex gap-3 py-4">
      <ProductImage id={l.imageId} icon={l.icon} alt="" className="size-20 shrink-0 text-xl" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link href={`/shop/p/${l.productSlug}`} className="font-semibold hover:underline">
          {name}
        </Link>
        <span className="text-sm text-text-muted">{l.variantLabel}</span>
        <Price t={t} pricePaise={l.pricePaise} mrpPaise={l.mrpPaise} />
        {l.problem && (
          <p role="alert" className="text-sm font-semibold text-danger">
            {t(PROBLEM[l.problem], { count: l.available })}
          </p>
        )}
        <div className="mt-1 flex flex-wrap items-center gap-3">
          {l.problem === 'low_stock' ? (
            <Button size="sm" onClick={() => setQty(l.variantId, l.available)}>
              {t('cart.takeLeft', { count: l.available })}
            </Button>
          ) : (
            (!l.problem || l.problem === 'shop_closed') && (
              <div className="w-28">
                <QtyButton variantId={l.variantId} name={name} max={l.available} />
              </div>
            )
          )}
          <Button size="sm" variant="ghost" onClick={() => remove([l.variantId])}>
            {t('admin.remove')}
          </Button>
        </div>
      </div>
    </li>
  );
}

export function CartView() {
  const { t } = useI18n();
  const { ready, items, remove } = useCart();
  const { city } = useCity();
  const { quote, error, reload } = useQuote(city.slug);

  let body;
  if (!ready) body = <p className="text-text-muted">{t('common.loading')}</p>;
  else if (!items.length)
    body = (
      <EmptyState icon="🛒" title={t('cart.empty')} text={t('cart.emptyText')}>
        <Link href="/shop" className={buttonVariants({})}>
          {t('home.startShopping')}
        </Link>
      </EmptyState>
    );
  else if (error)
    body = (
      <EmptyState icon="📡" title={t('errors.generic')} text={error}>
        <Button onClick={reload}>{t('common.retry')}</Button>
      </EmptyState>
    );
  else if (!quote) body = <p className="text-text-muted">{t('common.loading')}</p>;
  else
    body = (
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-4">
          {quote.missing.length > 0 && (
            <Card className="flex flex-wrap items-center justify-between gap-3">
              <Notice kind="error">{t('cart.gone', { count: quote.missing.length })}</Notice>
              <Button size="sm" variant="outline" onClick={() => remove(quote.missing)}>
                {t('admin.remove')}
              </Button>
            </Card>
          )}
          {quote.shops.map((s) => (
            <Card key={s.shopSlug}>
              <h2 className="font-bold">
                <Link href={`/shop/store/${s.shopSlug}`} className="hover:underline">
                  {s.shopName}
                </Link>
              </h2>
              {s.toFreeDeliveryPaise > 0 && (
                <p className="text-sm text-text-muted">
                  {t('cart.addForFree', { amount: formatINR(s.toFreeDeliveryPaise) })}
                </p>
              )}
              <ul className="divide-y divide-border">
                {s.lines.map((l) => (
                  <Line key={l.variantId} l={l} />
                ))}
              </ul>
            </Card>
          ))}
        </div>
        <Card className="flex flex-col gap-4 lg:sticky lg:top-24">
          <Totals quote={quote} />
          {quote.shops.length > 1 && (
            <p className="text-sm text-text-muted">
              {t('cart.manyShops', { count: quote.shops.length })}
            </p>
          )}
          {quote.canOrder ? (
            <Link href="/checkout" className={buttonVariants({ size: 'lg', block: true })}>
              {t('cart.checkout')}
            </Link>
          ) : (
            <p className="font-semibold text-danger">{t('cart.fixFirst')}</p>
          )}
        </Card>
      </div>
    );
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('nav.cart')}</h1>
      {body}
    </div>
  );
}
