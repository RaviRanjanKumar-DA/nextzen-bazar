import { formatINR, type OrderView } from '@nextzen/shared';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { AddressPicker, useAddresses } from '@/address';
import { Check, Empty, Line, NeedLogin, Notice } from '@/bits';
import { useCart } from '@/cart';
import { CouponBox } from '@/coupon-box';
import { useI18n } from '@/i18n';
import { apiMessage, apiReason } from '@/load';
import { useSession } from '@/session';
import { useQuote } from '@/shop';
import { Totals } from '@/totals';
import { useTheme } from '@/theme';
import { Button, Card, Field, Screen, Txt } from '@/ui';

export default function Checkout() {
  return (
    <NeedLogin>
      <CheckoutForm />
    </NeedLogin>
  );
}

function CheckoutForm() {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { api } = useSession();
  const { ready, items, remove } = useCart();
  const addresses = useAddresses();
  const { address } = addresses;
  const [note, setNote] = useState('');
  const [coupon, setCoupon] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One id for this checkout: tapping twice, or retrying after a lost connection, orders once.
  const [checkoutId] = useState(randomUUID);
  const { quote, error: quoteError, reload } = useQuote(address?.city ?? null, coupon);

  async function place() {
    if (!address || !quote) return;
    setBusy(true);
    setError(null);
    try {
      const orders = await api.post<OrderView[]>('/orders', {
        checkoutId,
        addressId: address.id,
        items,
        paymentMethod: 'cod',
        expectedTotalPaise: quote.totalPaise,
        ...(note.trim() ? { note } : {}),
        ...(quote.coupon && !quote.coupon.problem ? { coupon: quote.coupon.code } : {}),
      });
      router.dismissTo('/cart');
      router.push(
        orders.length === 1
          ? { pathname: '/orders/[id]', params: { id: orders[0]!.id, fresh: '1' } }
          : { pathname: '/orders', params: { fresh: '1' } },
      );
      remove(items.map((i) => i.variantId));
    } catch (e) {
      const why = apiReason(e);
      setError(
        why === 'price_changed'
          ? t('checkout.priceChanged')
          : why === 'cart_changed'
            ? t('checkout.cartChanged')
            : why === 'coupon'
              ? t('coupon.changed')
              : apiMessage(e, t),
      );
      void reload();
      setBusy(false);
    }
  }

  if (ready && !items.length && !busy)
    return (
      <Screen>
        <Empty icon="🛒" title={t('cart.empty')} />
      </Screen>
    );
  // Paying online needs the payment company's window, which only the website has for now.
  const cash = !!quote?.cod.allowed;
  return (
    <Screen
      footer={
        <>
          <Notice kind="error">{error}</Notice>
          {quote && !quote.canOrder ? (
            <>
              <Notice kind="error">{t('checkout.cannotDeliver')}</Notice>
              <Button
                variant="outline"
                title={t('checkout.backToCart')}
                onPress={() => router.dismissTo('/cart')}
              />
            </>
          ) : quote && !cash ? (
            <Notice kind="error">
              {t('checkout.codLimit', { amount: formatINR(quote.cod.maxPaise) })}
            </Notice>
          ) : (
            <Button
              title={
                quote
                  ? t('checkout.place', { amount: formatINR(quote.totalPaise) })
                  : t('checkout.addAddress')
              }
              busy={busy}
              disabled={!quote || addresses.adding}
              onPress={() => void place()}
            />
          )}
        </>
      }
    >
      <Card style={{ gap: 12 }}>
        <Txt size="lg" weight="700">
          1. {t('checkout.deliverTo')}
        </Txt>
        <AddressPicker {...addresses} />
      </Card>
      <Card style={{ gap: 12 }}>
        <Txt size="lg" weight="700">
          2. {t('checkout.pay')}
        </Txt>
        <Check radio on={cash || !quote} disabled={!!quote && !cash} onPress={() => undefined}>
          <Txt weight="600">{t('checkout.cod')}</Txt>
          <Txt size="sm" muted>
            {t('checkout.codText')}
          </Txt>
        </Check>
        <Field label={t('checkout.note')} maxLength={300} value={note} onChangeText={setNote} />
      </Card>
      {address && (
        <Card style={{ gap: 12 }}>
          <Txt size="lg" weight="700">
            {t('checkout.summary')}
          </Txt>
          {quoteError ? (
            <Notice kind="error">{quoteError}</Notice>
          ) : !quote ? (
            <ActivityIndicator color={c.primary} />
          ) : (
            <>
              {quote.shops.flatMap((s) =>
                s.lines.map((l) => (
                  <Line
                    key={l.variantId}
                    label={`${l.qty} × ${(locale === 'hi' && l.nameHi) || l.name} (${l.variantLabel})`}
                    value={l.problem ? '—' : formatINR(l.pricePaise * l.qty)}
                    color={l.problem ? c.danger : undefined}
                  />
                )),
              )}
              <CouponBox quote={quote} code={coupon} onCode={setCoupon} />
              <Totals quote={quote} />
            </>
          )}
        </Card>
      )}
    </Screen>
  );
}
