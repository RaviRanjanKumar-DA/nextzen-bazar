import { cityName, formatDateIST, type ShopView } from '@nextzen/shared';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Empty, LoadedScreen, Notice } from '@/bits';
import { useI18n } from '@/i18n';
import { PagedList } from '@/lists';
import { useLoad } from '@/load';
import { ProductTile, useProducts } from '@/shop';
import { Card, Txt } from '@/ui';

export default function Store() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const load = useLoad(
    slug,
    (a) => a.get<ShopView>(`/shop/stores/${encodeURIComponent(slug)}`, { auth: false }),
    { open: true },
  );
  return <LoadedScreen load={load}>{(s) => <Products s={s} />}</LoadedScreen>;
}

function Products({ s }: { s: ShopView }) {
  const { t, locale } = useI18n();
  const pages = useProducts({ city: s.city, shop: s.slug });
  const city = cityName({ nameEn: s.cityNameEn, nameHi: s.cityNameHi }, locale);
  return (
    <>
      <Stack.Screen options={{ title: s.shopName }} />
      <PagedList
        pages={pages}
        columns={2}
        render={(p) => <ProductTile p={p} hideShop />}
        header={
          <Card>
            <Txt size="xl" weight="700">
              {s.shopName}
            </Txt>
            {s.description && <Txt>{s.description}</Txt>}
            <Txt muted>
              📍 {s.addressLine}, {city} {s.pincode}
            </Txt>
            <Txt size="sm" muted>
              {[
                t('shop.since', { date: formatDateIST(s.since, locale) }),
                s.gstin && `GSTIN ${s.gstin}`,
                s.fssai && `FSSAI ${s.fssai}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Txt>
            {!s.isOpen && <Notice kind="error">{t('shop.shopClosed')}</Notice>}
          </Card>
        }
        empty={<Empty icon="🛍️" title={t('shop.noneFound')} />}
      />
    </>
  );
}
