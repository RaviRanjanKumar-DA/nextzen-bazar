import {
  cityName,
  formatINR,
  slotLabel,
  type BookingPage,
  type BookingView,
} from '@nextzen/shared';
import { router } from 'expo-router';
import { View } from 'react-native';
import { Empty, LinkCard, NeedLogin, Row, StatusChip } from '@/bits';
import { useI18n } from '@/i18n';
import { PagedList } from '@/lists';
import { usePages } from '@/load';
import { Button, Txt } from '@/ui';

export default function Bookings() {
  return (
    <NeedLogin>
      <List />
    </NeedLogin>
  );
}

function List() {
  const { t, locale } = useI18n();
  const pages = usePages<BookingView, BookingPage>(
    'bookings',
    (a, page) => a.get('/bookings', { query: { page, pageSize: 15 } }),
    { fresh: true },
  );
  return (
    <PagedList
      pages={pages}
      empty={
        <Empty icon="🛠️" title={t('bookings.none')}>
          <Button title={t('services.book')} onPress={() => router.navigate('/services')} />
        </Empty>
      }
      render={(b) => (
        <LinkCard onPress={() => router.push(`/bookings/${b.id}`)}>
          <Row style={{ gap: 12 }}>
            <Txt size="2xl">{b.category.icon}</Txt>
            <View style={{ flex: 1, gap: 4 }}>
              <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <Txt weight="700">{cityName(b.category, locale)}</Txt>
                <StatusChip of="bookings" status={b.status} />
              </Row>
              <Txt size="sm">{slotLabel(b.slotStart, locale)}</Txt>
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt size="sm" muted lines={1} style={{ flex: 1 }}>
                  {b.items.map((i) => cityName(i, locale)).join(', ')}
                </Txt>
                <Txt weight="700">{formatINR(b.totalPaise)}</Txt>
              </Row>
            </View>
          </Row>
        </LinkCard>
      )}
    />
  );
}
