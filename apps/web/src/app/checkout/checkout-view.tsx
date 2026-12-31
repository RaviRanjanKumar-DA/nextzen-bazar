'use client';

import { ApiError, formatINR, type OrderView } from '@nextzen/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AddressPicker, useAddresses } from '@/components/address-picker';
import { useCart } from '@/components/cart-provider';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { EmptyState } from '@/components/shop/bits';
import { CouponBox } from '@/components/shop/coupon-box';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';
import { useLoggedIn } from '@/lib/use-load';
import { cn } from '@/lib/utils';
import { Totals } from '../cart/cart-view';
import { useQuote } from '../cart/use-quote';

type Method = OrderView['paymentMethod'];

export function CheckoutView() {
  const { t } = useI18n();
  const { api } = useSession();
  const router = useRouter();
  const loggedIn = useLoggedIn();
  const { ready, items, remove } = useCart();
  const addresses = useAddresses();
  const { list, address } = addresses;
  const [wanted, setWanted] = useState<Method>('cod');
  const [note, setNote] = useState('');
  const [coupon, setCoupon] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One id for this checkout: tapping twice, or retrying after a lost connection, orders once.
  const checkoutId = useRef('');
  useEffect(() => {
    checkoutId.current = crypto.randomUUID();
  }, []);

  const { quote, error: quoteError, reload } = useQuote(address?.city ?? null, coupon);

  const allowed = (m: Method) => !!quote && (m === 'online' ? quote.online : quote.cod).allowed;
  // What the customer chose, or the other one when that is not possible for this order.
  const method = allowed(wanted) ? wanted : (['online', 'cod'] as const).find(allowed);

  async function place() {
    if (!address || !quote || !method) return;
    setBusy(true);
    setError(null);
    try {
      const orders = await api.post<OrderView[]>('/orders', {
        checkoutId: checkoutId.current,
        addressId: address.id,
        items,
        paymentMethod: method,
        expectedTotalPaise: quote.totalPaise,
        ...(note.trim() ? { note } : {}),
        ...(quote.coupon && !quote.coupon.problem ? { coupon: quote.coupon.code } : {}),
      });
      setDone(true); // before the cart empties, so "empty cart" never flashes
      remove(items.map((i) => i.variantId));
      if (method === 'online') return router.replace(`/orders/${orders[0]!.id}?pay=1`);
      router.replace(orders.length === 1 ? `/orders/${orders[0]!.id}?new=1` : '/orders?new=1');
    } catch (e) {
      const why = e instanceof ApiError ? (e.details as { reason?: string })?.reason : undefined;
      setError(
        why === 'price_changed'
          ? t('checkout.priceChanged')
          : why === 'cart_changed'
            ? t('checkout.cartChanged')
            : why === 'coupon'
              ? t('coupon.changed')
              : apiMessage(e, t('errors.generic')),
      );
      void reload();
      setBusy(false);
    }
  }

  if (!loggedIn || !ready || done || (!list && !addresses.error))
    return <p className="p-8 text-center text-text-muted">{t('common.loading')}</p>;
  if (!items.length)
    return (
      <div className="mx-auto max-w-2xl px-4 py-6">
        <EmptyState icon="🛒" title={t('cart.empty')}>
          <Link href="/shop" className={buttonVariants({})}>
            {t('home.startShopping')}
          </Link>
        </EmptyState>
      </div>
    );
  return (
    <div className="mx-auto grid max-w-6xl items-start gap-4 px-4 py-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-bold">{t('checkout.title')}</h1>
        {addresses.error && <Notice kind="error">{addresses.error}</Notice>}
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">1. {t('checkout.deliverTo')}</h2>
          <AddressPicker {...addresses} />
        </Card>
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">2. {t('checkout.pay')}</h2>
          {(
            [
              ['online', t('pay.online'), t('pay.onlineText')],
              ['cod', t('checkout.cod'), t('checkout.codText')],
            ] as const
          ).map(([m, title, text]) => {
            const off = !!quote && !allowed(m);
            // Switched off by us: do not show it. Only the cash limit needs an explanation.
            if (m === 'online' ? !allowed(m) : off && quote.totalPaise <= quote.cod.maxPaise)
              return null;
            return (
              <label
                key={m}
                className={cn(
                  'flex gap-3 rounded-md border p-3',
                  m === method ? 'border-primary bg-surface-alt' : 'border-border',
                  off && 'opacity-60',
                )}
              >
                <input
                  type="radio"
                  name="method"
                  checked={m === (method ?? 'cod')}
                  disabled={off}
                  onChange={() => setWanted(m)}
                  className="mt-1 size-4 shrink-0"
                />
                <span>
                  <span className="font-semibold">{title}</span>
                  <span className="block text-sm text-text-muted">
                    {off ? t('pay.codUpTo', { amount: formatINR(quote.cod.maxPaise) }) : text}
                  </span>
                </span>
              </label>
            );
          })}
          <Field label={t('checkout.note')}>
            <Input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </Card>
      </div>

      <Card className="flex flex-col gap-4 lg:sticky lg:top-24">
        <h2 className="text-lg font-bold">{t('checkout.summary')}</h2>
        {!address ? (
          <p className="text-text-muted">{t('checkout.addAddress')}</p>
        ) : quoteError ? (
          <Notice kind="error">{quoteError}</Notice>
        ) : !quote ? (
          <p className="text-text-muted">{t('common.loading')}</p>
        ) : (
          <>
            <ul className="flex flex-col gap-1 text-sm">
              {quote.shops.flatMap((s) =>
                s.lines.map((l) => (
                  <li key={l.variantId} className="flex justify-between gap-3">
                    <span className={cn(l.problem && 'text-danger line-through')}>
                      {l.qty} × {l.name} ({l.variantLabel})
                    </span>
                    <span>{formatINR(l.pricePaise * l.qty)}</span>
                  </li>
                )),
              )}
            </ul>
            <CouponBox quote={quote} code={coupon} onCode={setCoupon} />
            <Totals quote={quote} />
            {error && <Notice kind="error">{error}</Notice>}
            {!quote.canOrder ? (
              <>
                <Notice kind="error">{t('checkout.cannotDeliver')}</Notice>
                <Link href="/cart" className={buttonVariants({ variant: 'outline' })}>
                  {t('checkout.backToCart')}
                </Link>
              </>
            ) : !method ? (
              <Notice kind="error">
                {t('checkout.codLimit', { amount: formatINR(quote.cod.maxPaise) })}
              </Notice>
            ) : (
              <Button
                size="lg"
                block
                disabled={busy || addresses.adding}
                onClick={() => void place()}
              >
                {busy
                  ? t('common.loading')
                  : t(method === 'online' ? 'pay.place' : 'checkout.place', {
                      amount: formatINR(quote.totalPaise),
                    })}
              </Button>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
