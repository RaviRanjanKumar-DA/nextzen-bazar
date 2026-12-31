import { cityName, formatINR, type ServiceCategoryCard } from '@nextzen/shared';
import { router } from 'expo-router';
import { View } from 'react-native';
import { Empty, LinkCard, Row, Waiting } from '@/bits';
import { CityPicker } from '@/city-picker';
import { useI18n } from '@/i18n';
import { useLoad } from '@/load';
import { useSite } from '@/site';
import { Screen, Txt } from '@/ui';

export default function Services() {
  const { t, locale } = useI18n();
  const { city } = useSite();
  const { data, error, reload, pull } = useLoad(
    `services-${city.slug}`,
    (a) =>
      a.get<ServiceCategoryCard[]>('/services/categories', {
        auth: false,
        query: { city: city.slug },
      }),
    { open: true },
  );
  return (
    <Screen pull={pull}>
      <CityPicker />
      <Txt size="xl" weight="700">
        {t('services.title', { city: cityName(city, locale) })}
      </Txt>
      <Txt muted>{t('services.intro')}</Txt>
      {!data ? (
        <Waiting error={error} retry={reload} />
      ) : !data.length ? (
        <Empty icon="🛠️" title={t('services.off')} />
      ) : (
        data.map((s) => (
          <LinkCard key={s.slug} onPress={() => router.push(`/services/${s.slug}`)}>
            <Row style={{ gap: 14 }}>
              <Txt size="2xl">{s.icon}</Txt>
              <View style={{ flex: 1 }}>
                <Txt weight="700">{cityName(s, locale)}</Txt>
                <Txt size="sm" muted>
                  {[
                    s.fromPaise !== null && t('services.from', { price: formatINR(s.fromPaise) }),
                    !s.workers && t('services.noWorkers', { city: cityName(city, locale) }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Txt>
              </View>
              <Txt muted>›</Txt>
            </Row>
          </LinkCard>
        ))
      )}
      {(['how1', 'how2', 'how3'] as const).map((k) => (
        <View key={k}>
          <Txt weight="700">✓ {t(`services.${k}`)}</Txt>
          <Txt size="sm" muted>
            {t(`services.${k}Text`)}
          </Txt>
        </View>
      ))}
    </Screen>
  );
}
