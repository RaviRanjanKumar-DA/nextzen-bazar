import { formatDateTimeIST, formatINR, type OrderView, type Paged } from '@nextzen/shared';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { Empty, LinkCard, NeedLogin, Notice, Photo, Row, StatusChip } from '@/bits';
import { useI18n } from '@/i18n';
import { PagedList } from '@/lists';
import { usePages } from '@/load';
import { Button, Txt } from '@/ui';

export default function Orders() {
  return (
    <NeedLogin>
      <List />
    </NeedLogin>
  );
}

function List() {
  const { t, locale } = useI18n();
  const { fresh } = useLocalSearchParams<{ fresh?: string }>();
  const pages = usePages<OrderView, Paged<OrderView>>(
    'orders',
    (a, page) => a.get('/orders', { query: { page, pageSize: 15 } }),
    { fresh: true },
  );
  return (
    <PagedList
      pages={pages}
      header={fresh ? <Notice kind="ok">{t('orders.thanks')}</Notice> : undefined}
      empty={
        <Empty icon="📦" title={t('orders.none')}>
          <Button title={t('home.startShopping')} onPress={() => router.navigate('/shop')} />
        </Empty>
      }
      render={(o) => (
        <LinkCard onPress={() => router.push(`/orders/${o.id}`)}>
          <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <Txt weight="700">{o.shopName}</Txt>
            <StatusChip of="orders" status={o.status} />
          </Row>
          <Txt size="sm" muted>
            {o.number} · {formatDateTimeIST(o.createdAt, locale)}
          </Txt>
          <Row>
            {o.items.slice(0, 2).map((i) => (
              <Photo key={i.id} id={i.imageId} icon="🛍️" size={44} />
            ))}
            <View style={{ flex: 1 }}>
              <Txt size="sm" muted lines={2}>
                {o.items.map((i) => i.name).join(', ')}
              </Txt>
            </View>
            <Txt weight="700">{formatINR(o.totalPaise)}</Txt>
          </Row>
        </LinkCard>
      )}
    />
  );
}
