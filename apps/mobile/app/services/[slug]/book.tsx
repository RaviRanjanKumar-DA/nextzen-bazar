import {
  cityName,
  duration,
  formatINR,
  slotLabel,
  type BookingView,
  type ServiceCategoryView,
} from '@nextzen/shared';
import { randomUUID } from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { AddressPicker, useAddresses } from '@/address';
import { Empty, Line, NeedLogin, Notice } from '@/bits';
import { useI18n } from '@/i18n';
import { apiMessage, apiReason, useLoad } from '@/load';
import { readPicks, savePicks } from '@/picks';
import { useSession } from '@/session';
import { SlotPicker } from '@/slot-picker';
import { Button, Card, Field, Screen, Txt } from '@/ui';

export default function Book() {
  return (
    <NeedLogin>
      <BookForm />
    </NeedLogin>
  );
}

function BookForm() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { t, locale } = useI18n();
  const { api } = useSession();
  const addresses = useAddresses();
  const { address } = addresses;
  const [picks] = useState(() => readPicks(slug));
  const [start, setStart] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One id for this screen: tapping twice, or retrying after a lost connection, books once.
  const [requestId] = useState(randomUUID);

  const city = address?.city ?? null;
  const cat = useLoad(city && `${slug}-${city}-${version}`, (a) =>
    a.get<ServiceCategoryView>(`/services/categories/${encodeURIComponent(slug)}`, {
      query: { city: city! },
    }),
  );
  const chosen = cat.data?.services.filter((s) => picks[s.id]) ?? [];
  const total = chosen.reduce((n, s) => n + s.pricePaise * picks[s.id]!, 0);
  const minutes = chosen.reduce((n, s) => n + s.minutes * picks[s.id]!, 0);

  async function book() {
    if (!address || !start) return;
    setBusy(true);
    setError(null);
    try {
      const b = await api.post<BookingView>('/bookings', {
        requestId,
        addressId: address.id,
        category: slug,
        items: chosen.map((s) => ({ serviceId: s.id, qty: picks[s.id]! })),
        slotStart: start,
        expectedTotalPaise: total,
        ...(note.trim() ? { note } : {}),
      });
      savePicks(slug, {});
      router.dismissTo('/services');
      router.push({ pathname: '/bookings/[id]', params: { id: b.id, fresh: '1' } });
    } catch (e) {
      const why = apiReason(e);
      if (why === 'slot_taken') setStart(null);
      setError(
        why === 'slot_taken'
          ? t('book.slotTaken')
          : why === 'price_changed'
            ? t('book.priceChanged')
            : apiMessage(e, t),
      );
      setVersion((v) => v + 1);
      setBusy(false);
    }
  }

  if (!Object.keys(picks).length || (cat.data && !chosen.length))
    return (
      <Screen>
        <Empty icon="🛠️" title={t('book.nothing')}>
          <Button title={t('services.choose')} onPress={() => router.back()} />
        </Empty>
      </Screen>
    );
  return (
    <Screen
      footer={
        <>
          <Notice kind="error">{error}</Notice>
          {start && <Txt weight="600">{slotLabel(start, locale)}</Txt>}
          <Button
            title={start ? t('book.confirm', { amount: formatINR(total) }) : t('book.pickTime')}
            busy={busy}
            disabled={!start || !chosen.length || addresses.adding}
            onPress={() => void book()}
          />
        </>
      }
    >
      <Card style={{ gap: 12 }}>
        <Txt size="lg" weight="700">
          1. {t('book.where')}
        </Txt>
        <AddressPicker {...addresses} />
      </Card>
      {address && !addresses.adding && (
        <Card style={{ gap: 12 }}>
          <Txt size="lg" weight="700">
            2. {t('book.when')}
          </Txt>
          {cat.missing ? (
            <Notice kind="error">{t('book.notHere')}</Notice>
          ) : cat.error ? (
            <Notice kind="error">{cat.error}</Notice>
          ) : (
            !!minutes && (
              <SlotPicker
                key={city}
                city={city!}
                category={slug}
                minutes={minutes}
                value={start}
                onChange={setStart}
                version={version}
              />
            )
          )}
          <Field label={t('book.note')} maxLength={300} value={note} onChangeText={setNote} />
        </Card>
      )}
      {!!chosen.length && (
        <Card>
          <Txt size="lg" weight="700">
            {cityName(cat.data!, locale)}
          </Txt>
          {chosen.map((s) => (
            <Line
              key={s.id}
              label={`${picks[s.id]} × ${cityName(s, locale)}`}
              value={formatINR(s.pricePaise * picks[s.id]!)}
            />
          ))}
          <Line bold label={t('bookings.total')} value={formatINR(total)} />
          <Txt size="sm" muted>
            {t('services.minutes', { time: duration(t, minutes) })}. {t('book.pay')}{' '}
            {t('book.extra')}
          </Txt>
        </Card>
      )}
    </Screen>
  );
}
