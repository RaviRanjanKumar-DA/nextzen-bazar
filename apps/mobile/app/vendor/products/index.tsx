import { formatINR, type Paged, type VendorProduct } from '@nextzen/shared';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Empty, LinkCard, NeedLogin, Photo, Row } from '@/bits';
import { useI18n } from '@/i18n';
import { PagedList } from '@/lists';
import { usePages } from '@/load';
import { useTheme } from '@/theme';
import { Button, Field, Txt } from '@/ui';

export default function VendorProducts() {
  return (
    <NeedLogin>
      <List />
    </NeedLogin>
  );
}

function List() {
  const { t } = useI18n();
  const { c } = useTheme();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const pages = usePages<VendorProduct, Paged<VendorProduct>>(
    `vendor-products-${q}`,
    (a, page) => a.get('/vendor/products', { query: { q: q || undefined, page } }),
    { fresh: true },
  );
  return (
    <PagedList
      pages={pages}
      header={
        <View style={{ gap: 10 }}>
          <Button
            title={`+ ${t('vendor.addProduct')}`}
            onPress={() => router.push('/vendor/products/new')}
          />
          <Field
            label={t('common.search')}
            returnKeyType="search"
            maxLength={100}
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => setQ(text.trim())}
          />
        </View>
      }
      empty={<Empty icon="📦" title={t(q ? 'admin.noResults' : 'vendor.firstProduct')} />}
      render={(p) => {
        const stock = p.variants.reduce((n, v) => n + v.stock, 0);
        return (
          <LinkCard onPress={() => router.push(`/vendor/products/${p.id}`)}>
            <Row style={{ gap: 12, alignItems: 'flex-start' }}>
              <Photo id={p.imageIds[0] ?? null} icon={p.icon} size={64} />
              <View style={{ flex: 1 }}>
                <Txt weight="600">{p.name}</Txt>
                <Txt size="sm" muted>
                  {p.variants.map((v) => `${v.label} ${formatINR(v.pricePaise)}`).join(' · ')}
                </Txt>
                <Txt size="sm" color={stock ? c.textMuted : c.danger}>
                  {t('vendor.stockSold', { stock, sold: p.soldCount })}
                </Txt>
                <Txt size="sm" weight="600" color={p.status === 'active' ? c.success : c.warning}>
                  {t(`vendor.status_${p.status}`)}
                </Txt>
              </View>
            </Row>
          </LinkCard>
        );
      }}
    />
  );
}
