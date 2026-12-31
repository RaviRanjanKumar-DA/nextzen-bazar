import type { MessageKey } from '@nextzen/i18n';
import { formatINR, productName, type CartProblem, type QuoteLine } from '@nextzen/shared';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Empty, Notice, Photo, Price, Row, Waiting } from '@/bits';
import { useCart } from '@/cart';
import { useI18n } from '@/i18n';
import { QtyButton, useQuote } from '@/shop';
import { useSite } from '@/site';
import { Totals } from '@/totals';
import { Button, Card, Screen, Txt } from '@/ui';

const PROBLEM: Record<CartProblem, MessageKey> = {
  unavailable: 'cart.unavailable',
  other_city: 'cart.otherCity',
  shop_closed: 'shop.shopClosed',
  out_of_stock: 'shop.outOfStock',
  low_stock: 'cart.lowStock',
};

function CartLine({ l }: { l: QuoteLine }) {
  const { t, locale } = useI18n();
  const { setQty, remove } = useCart();
  const name = productName(l, locale);
  return (
    <Row style={{ alignItems: 'flex-start', gap: 12, paddingVertical: 8 }}>
      <Photo id={l.imageId} icon={l.icon} size={72} />
      <View style={{ flex: 1, gap: 4 }}>
        <Pressable accessibilityRole="link" onPress={() => router.push(`/shop/p/${l.productSlug}`)}>
          <Txt weight="600">{name}</Txt>
          <Txt size="sm" muted>
            {l.variantLabel}
          </Txt>
        </Pressable>
        <Price pricePaise={l.pricePaise} mrpPaise={l.mrpPaise} />
        {l.problem && <Notice kind="error">{t(PROBLEM[l.problem], { count: l.available })}</Notice>}
        <Row style={{ flexWrap: 'wrap' }}>
          {l.problem === 'low_stock' ? (
            <Button
              small
              title={t('cart.takeLeft', { count: l.available })}
              onPress={() => setQty(l.variantId, l.available)}
            />
          ) : (
            (!l.problem || l.problem === 'shop_closed') && (
              <QtyButton variantId={l.variantId} name={name} max={l.available} />
            )
          )}
          <Button
            small
            variant="link"
            title={t('admin.remove')}
            label={`${t('admin.remove')}: ${name}`}
            onPress={() => remove([l.variantId])}
          />
        </Row>
      </View>
    </Row>
  );
}

export default function Cart() {
  const { t } = useI18n();
  const { ready, items, remove } = useCart();
  const { city } = useSite();
  const { quote, error, reload } = useQuote(city.slug);

  if (ready && !items.length)
    return (
      <Screen>
        <Empty icon="🛒" title={t('cart.empty')} text={t('cart.emptyText')}>
          <Button title={t('home.startShopping')} onPress={() => router.navigate('/shop')} />
        </Empty>
      </Screen>
    );
  if (error || !quote)
    return (
      <Screen>
        <Waiting error={error} retry={reload} />
      </Screen>
    );
  return (
    <Screen
      footer={
        quote.canOrder ? (
          <Button
            title={`${t('cart.checkout')} · ${formatINR(quote.totalPaise)}`}
            onPress={() => router.push('/checkout')}
          />
        ) : (
          <Notice kind="error">{t('cart.fixFirst')}</Notice>
        )
      }
    >
      {quote.missing.length > 0 && (
        <Card>
          <Notice kind="error">{t('cart.gone', { count: quote.missing.length })}</Notice>
          <Button
            small
            variant="outline"
            title={t('admin.remove')}
            onPress={() => remove(quote.missing)}
          />
        </Card>
      )}
      {quote.shops.map((s) => (
        <Card key={s.shopSlug}>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push(`/shop/store/${s.shopSlug}`)}
          >
            <Txt weight="700" size="lg">
              {s.shopName}
            </Txt>
          </Pressable>
          {s.toFreeDeliveryPaise > 0 && (
            <Txt size="sm" muted>
              {t('cart.addForFree', { amount: formatINR(s.toFreeDeliveryPaise) })}
            </Txt>
          )}
          {s.lines.map((l) => (
            <CartLine key={l.variantId} l={l} />
          ))}
        </Card>
      ))}
      <Card>
        <Totals quote={quote} />
        {quote.shops.length > 1 && (
          <Txt size="sm" muted>
            {t('cart.manyShops', { count: quote.shops.length })}
          </Txt>
        )}
      </Card>
    </Screen>
  );
}
