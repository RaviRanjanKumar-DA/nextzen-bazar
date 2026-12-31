import {
  BOOKING_FLOW,
  canChangeBooking,
  cityName,
  formatINR,
  OPEN_BOOKING,
  slotLabel,
  type BookingView,
} from '@nextzen/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image, View } from 'react-native';
import {
  CallButton,
  CodeCard,
  fileUrl,
  LoadedScreen,
  NeedLogin,
  Notice,
  RateForm,
  Rating,
  ReasonForm,
  Row,
  StatusChip,
  Steps,
} from '@/bits';
import { BookingItems } from '@/booking-items';
import { useI18n } from '@/i18n';
import { formatPhone } from '@/lib/format';
import { useAction, useEvery, useLoad } from '@/load';
import { useSession } from '@/session';
import { SlotPicker } from '@/slot-picker';
import { useTheme } from '@/theme';
import { Button, Card, Screen, Txt, type Refresh } from '@/ui';

export default function Booking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useLoad(id, (a) => a.get<BookingView>(`/bookings/${encodeURIComponent(id)}`));
  const open = !!load.data && OPEN_BOOKING.includes(load.data.status);
  useEvery(open ? 15_000 : null, load.reload);
  return (
    <NeedLogin>
      <LoadedScreen load={load}>
        {(b) => <Details b={b} setData={load.setData} pull={load.pull} />}
      </LoadedScreen>
    </NeedLogin>
  );
}

function Details({
  b,
  setData,
  pull,
}: {
  b: BookingView;
  setData: (b: BookingView) => void;
  pull: Refresh;
}) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { api } = useSession();
  const { fresh } = useLocalSearchParams<{ fresh?: string }>();
  const act = useAction();
  const [asking, setAsking] = useState<'cancel' | 'time' | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const at = (BOOKING_FLOW as readonly string[]).indexOf(b.status);
  const canChange = canChangeBooking(b.status);
  const w = b.status === 'cancelled' ? null : b.worker;
  return (
    <Screen pull={pull}>
      <Stack.Screen options={{ title: b.number }} />
      {fresh && b.status === 'requested' && <Notice kind="ok">{t('bookings.thanks')}</Notice>}
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Txt size="xl" weight="700">
          {b.category.icon} {cityName(b.category, locale)}
        </Txt>
        <StatusChip of="bookings" status={b.status} />
      </Row>
      <Txt>
        {t('bookings.arrives')}: <Txt weight="700">{slotLabel(b.slotStart, locale)}</Txt>
      </Txt>

      {b.finishCode && (
        <CodeCard
          title={t('bookings.code')}
          text={t('bookings.codeText', { amount: formatINR(b.totalPaise) })}
          code={b.finishCode}
        />
      )}
      {w && (
        <Card>
          <Row style={{ gap: 12 }}>
            {w.photoId && (
              <Image
                source={{ uri: fileUrl(w.photoId) }}
                accessibilityLabel={t('workerPhoto.alt', { name: w.name })}
                style={{ width: 72, height: 72, borderRadius: 14, backgroundColor: c.surfaceAlt }}
              />
            )}
            <View style={{ flex: 1, alignItems: 'flex-start' }}>
              <Txt size="sm" muted>
                {t('bookings.yourWorker')}
              </Txt>
              <Txt size="lg" weight="700">
                {w.name}
              </Txt>
              <Rating value={w.rating} count={w.ratingCount} />
              {w.experienceYears > 0 && (
                <Txt size="sm" muted>
                  {t('bookings.experience', { count: w.experienceYears })}
                </Txt>
              )}
            </View>
          </Row>
          {w.phone && <CallButton phone={w.phone} title={t('bookings.call')} />}
          {b.status === 'completed' &&
            (b.rating ? (
              <Txt color={c.success}>{t('orders.youRated', { rating: b.rating })}</Txt>
            ) : (
              <RateForm
                label={t('bookings.rate')}
                onSend={async (r) =>
                  setData(await api.post<BookingView>(`/bookings/${b.id}/review`, r))
                }
              />
            ))}
        </Card>
      )}
      {b.status === 'requested' && <Txt muted>{t('bookings.requestedText')}</Txt>}

      {at >= 0 ? (
        <Steps
          at={at}
          steps={BOOKING_FLOW.map((k, i) => ({
            key: k,
            label: t(`bookings.${k}`),
            // A job can go back and be taken again: the latest time counts.
            time: i <= at ? b.events.filter((e) => e.status === k).at(-1)?.createdAt : undefined,
          }))}
        />
      ) : (
        <Card>
          <Txt weight="600">
            {t(b.statusReason === 'no_worker' ? 'bookings.noWorker' : 'bookings.cancelledText')}
          </Txt>
          {b.statusReason && b.statusReason !== 'no_worker' && <Txt muted>{b.statusReason}</Txt>}
          <Button
            small
            title={t('bookings.bookAgain')}
            onPress={() => router.push(`/services/${b.category.slug}`)}
          />
        </Card>
      )}
      <Card>
        <BookingItems b={b} />
        <Txt size="sm" muted>
          {t(`orders.pay_${b.paymentStatus}`)}
          {OPEN_BOOKING.includes(b.status) && ` · ${t('book.pay')}`}
        </Txt>
      </Card>
      <Card>
        <Txt weight="700">{t('bookings.visit')}</Txt>
        <Txt>
          {b.visit.name}, {formatPhone(b.visit.phone)}
        </Txt>
        <Txt muted>
          {b.visit.address} {b.visit.pincode}
        </Txt>
        {b.note && <Txt muted>“{b.note}”</Txt>}
      </Card>

      <Notice kind="error">{act.error}</Notice>
      {canChange && !asking && (
        <>
          <Button
            variant="outline"
            title={t('bookings.changeTime')}
            onPress={() => setAsking('time')}
          />
          <Button variant="link" title={t('bookings.cancel')} onPress={() => setAsking('cancel')} />
        </>
      )}
      {canChange && asking === 'time' && (
        <Card style={{ gap: 12 }}>
          <Txt weight="700">{t('bookings.changeTime')}</Txt>
          <SlotPicker
            city={b.city}
            category={b.category.slug}
            minutes={b.minutes}
            value={start}
            onChange={setStart}
          />
          <Txt size="sm" muted>
            {t('bookings.changeText')}
          </Txt>
          <Row>
            <Button
              title={t('bookings.saveTime')}
              busy={act.busy}
              disabled={!start}
              onPress={() =>
                void act.run(async () => {
                  setData(
                    await api.post<BookingView>(`/bookings/${b.id}/reschedule`, {
                      slotStart: start,
                    }),
                  );
                  setAsking(null);
                  setStart(null);
                })
              }
            />
            <Button variant="link" title={t('common.back')} onPress={() => setAsking(null)} />
          </Row>
        </Card>
      )}
      {canChange && asking === 'cancel' && (
        <ReasonForm
          label={t('orders.cancelWhy')}
          action={t('bookings.cancel')}
          busy={act.busy}
          onCancel={() => setAsking(null)}
          onSubmit={(reason) =>
            void act.run(async () =>
              setData(await api.post<BookingView>(`/bookings/${b.id}/cancel`, { reason })),
            )
          }
        />
      )}
    </Screen>
  );
}
