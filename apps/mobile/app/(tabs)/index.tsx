import {
  cityName,
  formatINR,
  MODULES,
  PILOT_MODULES,
  SHOP_CATEGORIES,
  type CategoryView,
  type ModuleKey,
  type ProductList,
  type ServiceCategoryCard,
} from '@nextzen/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import logo from '../../assets/logo.png';
import { Row, Waiting } from '@/bits';
import { CityPicker } from '@/city-picker';
import { useI18n } from '@/i18n';
import { useLoad } from '@/load';
import { ProductTile } from '@/shop';
import { useSite } from '@/site';
import { useTheme } from '@/theme';
import { Button, Card, Field, Screen, Txt } from '@/ui';

const SOON: Partial<Record<ModuleKey, string>> = {
  health: '🩺',
  property: '🏠',
  rental: '🛵',
  travel: '🚆',
  govt: '📄',
  garden: '🌿',
};

function Heading({ title, onAll }: { title: string; onAll?: () => void }) {
  const { t } = useI18n();
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <Txt size="xl" weight="700" style={{ flex: 1 }}>
        {title}
      </Txt>
      {onAll && <Button small variant="link" title={t('common.viewAll')} onPress={onAll} />}
    </Row>
  );
}

/** Picture and name in a grid of three or two. */
function Tile({
  icon,
  title,
  text,
  wide,
  onPress,
}: {
  icon: string;
  title: string;
  text?: string;
  wide?: boolean;
  onPress: () => void;
}) {
  const { c, radius } = useTheme();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => ({
        width: wide ? '48.5%' : '31.5%',
        flexDirection: wide ? 'row' : 'column',
        alignItems: 'center',
        gap: wide ? 10 : 4,
        padding: 10,
        borderRadius: radius.lg,
        backgroundColor: c.surfaceAlt,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Txt size="2xl">{icon}</Txt>
      <View style={wide ? { flex: 1 } : {}}>
        <Txt size="sm" weight="600" style={wide ? {} : { textAlign: 'center' }}>
          {title}
        </Txt>
        {text && (
          <Txt size="xs" muted>
            {text}
          </Txt>
        )}
      </View>
    </Pressable>
  );
}

export default function Home() {
  const { t, locale } = useI18n();
  const { c, radius } = useTheme();
  const { city: here } = useSite();
  const city = cityName(here, locale);
  const [q, setQ] = useState('');
  const [place, setPlace] = useState('');
  const shop = useLoad(
    `home-${here.slug}`,
    async (a) => {
      const o = { auth: false };
      const products = (sort: string) =>
        a.get<ProductList>('/shop/products', {
          ...o,
          query: { city: here.slug, sort, inStock: '1', pageSize: 10 },
        });
      const [categories, services, popular, newest] = await Promise.all([
        a.get<CategoryView[]>('/shop/categories', o),
        a
          .get<ServiceCategoryCard[]>('/services/categories', { ...o, query: { city: here.slug } })
          .catch(() => []), // home services can be switched off for a city
        products('popular'),
        products('newest'),
      ]);
      return { categories, services, popular, newest };
    },
    { open: true },
  );
  const alerts = useLoad('unread', (a) => a.get<{ count: number }>('/alerts/unread'));
  const d = shop.data;
  const search = () =>
    router.navigate({ pathname: '/shop', params: { q: q.trim(), category: '' } });
  const rail = (title: string, list: ProductList | undefined) =>
    !!list?.items.length && (
      <View style={{ gap: 10 }}>
        <Heading title={title} onAll={() => router.navigate('/shop')} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -16 }}
          contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}
        >
          {list.items.map((p) => (
            <ProductTile key={p.id} p={p} width={160} />
          ))}
        </ScrollView>
      </View>
    );

  return (
    <Screen pull={shop.pull}>
      <CityPicker />
      {!!alerts.data?.count && (
        <Button
          variant="accent"
          title={`🔔 ${t('alerts.unread', { count: alerts.data.count })}`}
          onPress={() => router.push('/alerts')}
        />
      )}
      <Field
        label={t('common.search')}
        placeholder={t('shop.searchPlaceholder')}
        returnKeyType="search"
        maxLength={100}
        value={q}
        onChangeText={setQ}
        onSubmitEditing={search}
      />
      <View style={{ backgroundColor: c.primary, borderRadius: radius.xl, padding: 20, gap: 10 }}>
        <Txt weight="600" color={c.accent}>
          {t('home.heroCity', { city })}
        </Txt>
        <Txt size="2xl" weight="800" color={c.onPrimary}>
          {t('home.heroTitle')}
        </Txt>
        <Txt color={c.onPrimary}>{t('home.heroText')}</Txt>
        <Button
          variant="accent"
          title={t('home.startShopping')}
          style={{ alignSelf: 'flex-start' }}
          onPress={() => router.navigate('/shop')}
        />
      </View>

      {!d && shop.error && <Waiting error={shop.error} retry={shop.reload} />}
      <Heading title={t('shop.categories')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(d?.categories ?? SHOP_CATEGORIES).map((k) => (
          <Tile
            key={k.slug}
            icon={k.icon}
            title={cityName(k, locale)}
            onPress={() =>
              router.navigate({ pathname: '/shop', params: { category: k.slug, q: '' } })
            }
          />
        ))}
      </View>

      {rail(t('home.popularIn', { city }), d?.popular)}
      {!!d?.services.length && (
        <View style={{ gap: 10 }}>
          <Heading title={t('modules.home_services')} onAll={() => router.navigate('/services')} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {d.services.slice(0, 6).map((s) => (
              <Tile
                key={s.slug}
                wide
                icon={s.icon}
                title={cityName(s, locale)}
                text={
                  s.fromPaise === null
                    ? undefined
                    : t('services.from', { price: formatINR(s.fromPaise) })
                }
                onPress={() => router.push(`/services/${s.slug}`)}
              />
            ))}
          </View>
        </View>
      )}

      <Card style={{ backgroundColor: c.surfaceAlt }}>
        <Heading
          title={t('directory.heading', { city })}
          onAll={() => router.push(`/city/${here.slug}`)}
        />
        <Txt muted>{t('directory.chooseIntro')}</Txt>
        <Field
          label={t('directory.searchLabel')}
          placeholder={t('directory.placeholder')}
          returnKeyType="search"
          maxLength={80}
          value={place}
          onChangeText={setPlace}
          onSubmitEditing={() =>
            router.push({ pathname: '/city/[city]', params: { city: here.slug, q: place.trim() } })
          }
        />
      </Card>
      {(d?.popular.total ?? 0) > 10 && rail(t('home.newIn', { city }), d?.newest)}

      <Heading title={t('home.servicesTitle')} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {MODULES.filter((m) => !PILOT_MODULES.includes(m) && SOON[m]).map((m) => (
          <View key={m} style={{ width: '31.5%', alignItems: 'center', opacity: 0.6, padding: 8 }}>
            <Txt size="2xl">{SOON[m]}</Txt>
            <Txt size="sm" muted style={{ textAlign: 'center' }}>
              {t(`modules.${m}`)}
            </Txt>
          </View>
        ))}
      </View>
      <Image
        source={logo}
        accessibilityLabel={t('app.name')}
        style={{ width: '100%', height: 120, borderRadius: radius.xl }}
        resizeMode="cover"
      />
    </Screen>
  );
}
