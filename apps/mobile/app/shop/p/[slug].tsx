import {
  cityName,
  formatDateIST,
  productName,
  type ProductList,
  type ProductView,
} from '@nextzen/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { Choice, LoadedScreen, Notice, Photo, Price, Rating } from '@/bits';
import { useCart } from '@/cart';
import { useI18n } from '@/i18n';
import { useLoad } from '@/load';
import { ProductTile, QtyButton } from '@/shop';
import { useSite } from '@/site';
import { Button, Card, Screen, Txt } from '@/ui';

export default function Product() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const load = useLoad(
    slug,
    (a) => a.get<ProductView>(`/shop/products/${encodeURIComponent(slug)}`, { auth: false }),
    { open: true },
  );
  return <LoadedScreen load={load}>{(p) => <Details p={p} pull={load.pull} />}</LoadedScreen>;
}

function Details({
  p,
  pull,
}: {
  p: ProductView;
  pull: { refreshing: boolean; refresh: () => void };
}) {
  const { t, locale } = useI18n();
  const { width } = useWindowDimensions();
  const { city, cities, setCity } = useSite();
  const { qtyOf } = useCart();
  const [id, setId] = useState((p.variants.find((v) => v.available) ?? p.variants[0]!).id);
  const v = p.variants.find((x) => x.id === id) ?? p.variants[0]!;
  const other = city.slug !== p.shop.city ? cities.find((c) => c.slug === p.shop.city) : undefined;
  const name = productName(p, locale);
  const similar = useLoad(
    `similar-${p.id}`,
    async (a) =>
      (
        await a.get<ProductList>('/shop/products', {
          auth: false,
          query: { city: p.shop.city, category: p.category.slug, pageSize: 9 },
        })
      ).items.filter((i) => i.id !== p.id),
    { open: true },
  );
  const size = Math.min(width - 32, 420);

  return (
    <Screen
      pull={pull}
      footer={
        other ? (
          <>
            <Notice kind="error">{t('shop.onlyIn', { city: cityName(other, locale) })}</Notice>
            <Button
              variant="outline"
              title={t('shop.switchTo', { city: cityName(other, locale) })}
              onPress={() => setCity(other.slug)}
            />
          </>
        ) : !v.available ? (
          <Notice kind="error">{t('shop.outOfStock')}</Notice>
        ) : (
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <QtyButton variantId={v.id} name={`${name} ${v.label}`} max={v.available} large />
            </View>
            {qtyOf(v.id) > 0 && (
              <Button
                style={{ flex: 1 }}
                title={t('shop.goToCart')}
                onPress={() => router.navigate('/cart')}
              />
            )}
          </View>
        )
      }
    >
      <Stack.Screen options={{ title: name }} />
      {p.imageIds.length > 1 ? (
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          snapToInterval={size + 10}
          decelerationRate="fast"
          contentContainerStyle={{ gap: 10 }}
        >
          {p.imageIds.map((i) => (
            <Photo key={i} id={i} icon={p.icon} size={size} />
          ))}
        </ScrollView>
      ) : (
        <View style={{ alignItems: 'center' }}>
          <Photo id={p.imageIds[0] ?? null} icon={p.icon} size={size} />
        </View>
      )}
      <View style={{ gap: 6 }}>
        {p.brand && (
          <Txt weight="600" muted>
            {p.brand}
          </Txt>
        )}
        <Txt size="2xl" weight="700">
          {name}
        </Txt>
        <Rating value={p.rating} count={p.ratingCount} />
        <Price pricePaise={v.pricePaise} mrpPaise={v.mrpPaise} large />
        <Txt size="sm" muted>
          {t('shop.taxIncluded')}
        </Txt>
      </View>
      {p.variants.length > 1 ? (
        <Choice
          label={t('shop.chooseOption')}
          options={p.variants.map((x) => ({
            value: x.id,
            label: x.available ? x.label : `${x.label} · ${t('shop.outOfStock')}`,
          }))}
          value={id}
          onChange={setId}
        />
      ) : (
        <Txt weight="600">{v.label}</Txt>
      )}
      {!p.shop.isOpen && <Notice kind="error">{t('shop.shopClosed')}</Notice>}
      {v.available > 0 && v.available <= 5 && (
        <Notice kind="error">{t('shop.onlyLeft', { count: v.available })}</Notice>
      )}
      <Card>
        <Txt muted>{t('shop.soldBy')}</Txt>
        <Button
          variant="outline"
          title={`${p.shop.shopName}, ${cityName({ nameEn: p.shop.cityNameEn, nameHi: p.shop.cityNameHi }, locale)}`}
          onPress={() => router.push(`/shop/store/${p.shop.slug}`)}
        />
        <Txt size="sm" muted>
          💵 {t('shop.codLine')}
        </Txt>
        <Txt size="sm" muted>
          🔐 {t('home.trustCodeText')}
        </Txt>
      </Card>
      {p.description && (
        <View>
          <Txt size="lg" weight="700">
            {t('shop.details')}
          </Txt>
          <Txt>{p.description}</Txt>
        </View>
      )}
      <Txt size="lg" weight="700">
        {t('shop.reviews')}
      </Txt>
      {!p.reviews.length && <Txt muted>{t('shop.noReviews')}</Txt>}
      {p.reviews.map((r) => (
        <Card key={r.id}>
          <Rating value={r.rating} />
          {r.comment && <Txt>{r.comment}</Txt>}
          <Txt size="sm" muted>
            {r.author || t('shop.customer')} · {t('shop.boughtHere')} ·{' '}
            {formatDateIST(r.createdAt, locale)}
          </Txt>
        </Card>
      ))}
      {!!similar.data?.length && (
        <View style={{ gap: 10 }}>
          <Txt size="lg" weight="700">
            {t('shop.similar')}
          </Txt>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 12 }}
          >
            {similar.data.map((i) => (
              <ProductTile key={i.id} p={i} width={160} />
            ))}
          </ScrollView>
        </View>
      )}
    </Screen>
  );
}
