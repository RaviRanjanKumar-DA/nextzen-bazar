import {
  cityName,
  duration,
  formatDateIST,
  formatINR,
  MAX_SERVICE_QTY,
  type ServiceCategoryView,
} from '@nextzen/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { LoadedScreen, Rating, Row } from '@/bits';
import { useI18n } from '@/i18n';
import { useLoad } from '@/load';
import { readPicks, savePicks } from '@/picks';
import { Stepper } from '@/shop';
import { useSite } from '@/site';
import { useTheme } from '@/theme';
import { Button, Card, Screen, Txt, type Refresh } from '@/ui';

export default function ServiceCategory() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { city } = useSite();
  const load = useLoad(
    `${slug}-${city.slug}`,
    (a) =>
      a.get<ServiceCategoryView>(`/services/categories/${encodeURIComponent(slug)}`, {
        auth: false,
        query: { city: city.slug },
      }),
    { open: true },
  );
  return <LoadedScreen load={load}>{(s) => <Prices s={s} pull={load.pull} />}</LoadedScreen>;
}

function Prices({ s, pull }: { s: ServiceCategoryView; pull: Refresh }) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { city } = useSite();
  const [picks, setPicks] = useState(() => readPicks(s.slug));
  const set = (id: string, qty: number) => {
    const next = { ...picks, [id]: qty };
    if (!qty) delete next[id];
    setPicks(next);
    savePicks(s.slug, next);
  };
  const canBook = s.workers > 0;
  const chosen = s.services.filter((x) => picks[x.id]);
  const count = chosen.reduce((n, x) => n + picks[x.id]!, 0);
  const total = chosen.reduce((n, x) => n + x.pricePaise * picks[x.id]!, 0);
  const name = cityName(s, locale);
  const place = cityName(city, locale);
  return (
    <Screen
      pull={pull}
      footer={
        canBook &&
        count > 0 && (
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt weight="600" style={{ flex: 1 }}>
              {t('services.total', { count, amount: formatINR(total) })}
            </Txt>
            <Button
              title={t('services.next')}
              onPress={() => router.push(`/services/${s.slug}/book`)}
            />
          </Row>
        )
      }
    >
      <Stack.Screen options={{ title: name }} />
      <Row style={{ gap: 14 }}>
        <Txt size="2xl">{s.icon}</Txt>
        <View style={{ flex: 1, alignItems: 'flex-start' }}>
          <Txt size="xl" weight="700">
            {t('shop.categoryIn', { category: name, city: place })}
          </Txt>
          <Rating value={s.rating} count={s.ratingCount} />
        </View>
      </Row>
      {!canBook && (
        <Card style={{ backgroundColor: c.surfaceAlt }}>
          <Txt weight="700">{t('services.noWorkers', { city: place })}</Txt>
          <Txt size="sm" muted>
            {t('services.noWorkersText')}
          </Txt>
        </Card>
      )}
      <Txt size="lg" weight="700">
        {t('services.choose')}
      </Txt>
      {s.services.map((x) => {
        const title = cityName(x, locale);
        const details = locale === 'hi' ? (x.detailsHi ?? x.detailsEn) : x.detailsEn;
        const qty = picks[x.id] ?? 0;
        return (
          <Card key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Txt weight="600">{title}</Txt>
              {details && (
                <Txt size="sm" muted>
                  {details}
                </Txt>
              )}
              <Txt weight="700">
                {formatINR(x.pricePaise)}{' '}
                <Txt size="sm" muted>
                  · {t('services.minutes', { time: duration(t, x.minutes) })}
                </Txt>
              </Txt>
            </View>
            {canBook &&
              (qty ? (
                <Stepper
                  qty={qty}
                  max={MAX_SERVICE_QTY}
                  name={title}
                  onChange={(n) => set(x.id, n)}
                />
              ) : (
                <Button
                  small
                  variant="outline"
                  title={t('shop.add')}
                  label={`${t('shop.add')}: ${title}`}
                  onPress={() => set(x.id, 1)}
                />
              ))}
          </Card>
        );
      })}
      <Txt size="lg" weight="700">
        {t('services.reviews')}
      </Txt>
      {!s.reviews.length && <Txt muted>{t('services.noReviews')}</Txt>}
      {s.reviews.map((r) => (
        <Card key={r.id}>
          <Row>
            <Rating value={r.rating} />
            <Txt weight="600">{r.author || t('shop.customer')}</Txt>
            <Txt size="sm" muted>
              {formatDateIST(r.createdAt, locale)}
            </Txt>
          </Row>
          {r.comment && <Txt>{r.comment}</Txt>}
        </Card>
      ))}
    </Screen>
  );
}
