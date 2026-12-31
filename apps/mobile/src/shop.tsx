import {
  MAX_QTY,
  productName,
  type CartQuote,
  type ProductCard,
  type ProductList,
} from '@nextzen/shared';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Photo, Price, Rating } from './bits';
import { useCart } from './cart';
import { useI18n } from './i18n';
import { apiMessage, usePages } from './load';
import { useSession } from './session';
import { useTheme } from './theme';
import { Button, Txt } from './ui';

/** − 1 + */
export function Stepper({
  qty,
  max,
  onChange,
  name,
  large,
}: {
  qty: number;
  max: number;
  onChange: (qty: number) => void;
  name: string;
  large?: boolean;
}) {
  const { t } = useI18n();
  const { c, radius } = useTheme();
  const step = (sign: string, label: string, next: number, off: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${name}`}
      accessibilityState={{ disabled: off }}
      disabled={off}
      hitSlop={4}
      onPress={() => onChange(next)}
      style={{ flex: 1, alignItems: 'center', opacity: off ? 0.4 : 1 }}
    >
      <Txt size={large ? 'xl' : 'lg'} weight="800" color={c.onPrimary}>
        {sign}
      </Txt>
    </Pressable>
  );
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: large ? 48 : 36,
        minWidth: 104,
        borderRadius: radius.md,
        backgroundColor: c.primary,
      }}
    >
      {step('−', t('shop.less'), qty - 1, false)}
      <Txt weight="700" size={large ? 'lg' : 'base'} color={c.onPrimary}>
        {qty}
      </Txt>
      {step('+', t('shop.more'), qty + 1, qty >= max)}
    </View>
  );
}

/** "Add" that turns into − 1 +. */
export function QtyButton({
  variantId,
  name,
  max = MAX_QTY,
  large,
}: {
  variantId: string;
  name: string;
  max?: number;
  large?: boolean;
}) {
  const { t } = useI18n();
  const { ready, qtyOf, setQty } = useCart();
  const qty = qtyOf(variantId);
  if (qty)
    return (
      <Stepper
        qty={qty}
        max={Math.min(max, MAX_QTY)}
        name={name}
        large={large}
        onChange={(n) => setQty(variantId, n)}
      />
    );
  return (
    <Button
      title={t(large ? 'shop.addToCart' : 'shop.add')}
      label={`${t('shop.addToCart')}: ${name}`}
      variant={large ? 'accent' : 'outline'}
      small={!large}
      disabled={!ready}
      onPress={() => setQty(variantId, 1)}
    />
  );
}

export function ProductTile({
  p,
  width,
  hideShop,
}: {
  p: ProductCard;
  width?: number;
  hideShop?: boolean;
}) {
  const { t, locale } = useI18n();
  const { c, radius } = useTheme();
  const name = productName(p, locale);
  const open = () => router.push(`/shop/p/${p.slug}`);
  return (
    <View
      style={{
        // Half of the row, also when it is the only one in it.
        ...(width ? { width } : { flex: 1, maxWidth: '48.5%' }),
        backgroundColor: c.surface,
        borderColor: c.border,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: 10,
        gap: 8,
      }}
    >
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={name}
        onPress={open}
        style={{ flex: 1, gap: 4, opacity: p.inStock ? 1 : 0.6 }}
      >
        <Photo id={p.imageId} icon={p.icon} />
        <Txt weight="600" lines={2}>
          {name}
        </Txt>
        <Txt size="sm" muted lines={1}>
          {p.variantLabel}
          {!hideShop && ` · ${p.shopName}`}
        </Txt>
        <Rating value={p.rating} count={p.ratingCount} />
        <Price pricePaise={p.pricePaise} mrpPaise={p.mrpPaise} />
      </Pressable>
      {!p.inStock ? (
        <Txt size="sm" weight="600" color={c.danger} style={{ textAlign: 'center' }}>
          {t('shop.outOfStock')}
        </Txt>
      ) : p.variantCount > 1 ? (
        <Button
          small
          variant="outline"
          title={t('shop.options', { count: p.variantCount })}
          onPress={open}
        />
      ) : (
        <QtyButton variantId={p.variantId} name={name} />
      )}
    </View>
  );
}

export type ProductFilter = Partial<
  Record<
    'city' | 'q' | 'category' | 'shop' | 'minRupees' | 'maxRupees' | 'rating' | 'inStock' | 'sort',
    string
  >
>;
export const useProducts = (f: ProductFilter) =>
  usePages<ProductCard, ProductList>(
    `products-${JSON.stringify(f)}`,
    (a, page) => a.get('/shop/products', { query: { ...f, page, pageSize: 20 }, auth: false }),
    { open: true },
  );

/** The API's price for the current cart in a city; re-asked whenever the cart changes. */
export function useQuote(city: string | null, coupon: string | null = null) {
  const { api } = useSession();
  const { t } = useI18n();
  const { ready, items } = useCart();
  const [quote, setQuote] = useState<CartQuote | null>(null);
  const [error, setError] = useState<string | null>(null);
  const turn = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++turn.current;
    if (!city || !items.length) return setQuote(null);
    try {
      // A coupon depends on who is asking, so that price needs the login.
      const q = coupon
        ? await api.post<CartQuote>('/cart/quote', { items }, { query: { city, coupon } })
        : await api.post<CartQuote>('/shop/quote', { items }, { query: { city }, auth: false });
      if (mine !== turn.current) return;
      setQuote(q);
      setError(null);
    } catch (e) {
      if (mine === turn.current) setError(apiMessage(e, t));
    }
  }, [api, items, city, coupon, t]);
  useEffect(() => {
    if (ready) void reload();
  }, [ready, reload]);
  return { quote, error, reload };
}
