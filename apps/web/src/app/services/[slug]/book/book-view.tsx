'use client';

import { ApiError, formatINR, type BookingView, type ServiceCategoryView } from '@nextzen/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AddressPicker, useAddresses } from '@/components/address-picker';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { slotLabel } from '@/components/services/bits';
import { SlotPicker } from '@/components/services/slot-picker';
import { EmptyState } from '@/components/shop/bits';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';
import { duration, readPicks, savePicks, type Picks } from '@/lib/service-utils';
import { cityName } from '@/lib/shop-utils';
import { useLoad, useLoggedIn } from '@/lib/use-load';

export function BookView({ slug }: { slug: string }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const router = useRouter();
  const loggedIn = useLoggedIn();
  const addresses = useAddresses();
  const { address } = addresses;
  const [picks, setPicks] = useState<Picks | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One id for this screen: tapping twice, or retrying after a lost connection, books once.
  const requestId = useRef('');
  useEffect(() => {
    requestId.current = crypto.randomUUID();
    setPicks(readPicks(slug));
  }, [slug]);

  const city = address?.city ?? null;
  const cat = useLoad(city && `${slug}-${city}-${version}`, (a) =>
    a.get<ServiceCategoryView>(`/services/categories/${encodeURIComponent(slug)}`, {
      query: { city: city! },
    }),
  );
  const chosen = cat.data?.services.filter((s) => picks?.[s.id]) ?? [];
  const total = chosen.reduce((n, s) => n + s.pricePaise * picks![s.id]!, 0);
  const minutes = chosen.reduce((n, s) => n + s.minutes * picks![s.id]!, 0);

  async function book() {
    if (!address || !start) return;
    setBusy(true);
    setError(null);
    try {
      const b = await api.post<BookingView>('/bookings', {
        requestId: requestId.current,
        addressId: address.id,
        category: slug,
        items: chosen.map((s) => ({ serviceId: s.id, qty: picks![s.id]! })),
        slotStart: start,
        expectedTotalPaise: total,
        ...(note.trim() ? { note } : {}),
      });
      savePicks(slug, null);
      router.replace(`/bookings/${b.id}?new=1`);
    } catch (e) {
      const why = e instanceof ApiError ? (e.details as { reason?: string })?.reason : undefined;
      if (why === 'slot_taken') setStart(null);
      setError(
        why === 'slot_taken'
          ? t('book.slotTaken')
          : why === 'price_changed'
            ? t('book.priceChanged')
            : apiMessage(e, t('errors.generic')),
      );
      setVersion((v) => v + 1);
      setBusy(false);
    }
  }

  if (!loggedIn || !picks || (!addresses.list && !addresses.error))
    return <p className="p-8 text-center text-text-muted">{t('common.loading')}</p>;
  if (!Object.keys(picks).length || (cat.data && !chosen.length))
    return (
      <div className="mx-auto max-w-2xl px-4 py-6">
        <EmptyState icon="🛠️" title={t('book.nothing')}>
          <Link href={`/services/${slug}`} className={buttonVariants({})}>
            {t('services.choose')}
          </Link>
        </EmptyState>
      </div>
    );
  return (
    <div className="mx-auto grid max-w-6xl items-start gap-4 px-4 py-6 lg:grid-cols-[1fr_22rem]">
      <div className="flex min-w-0 flex-col gap-4">
        <h1 className="text-2xl font-bold">{t('book.title')}</h1>
        {addresses.error && <Notice kind="error">{addresses.error}</Notice>}
        <Card className="flex flex-col gap-3">
          <h2 className="text-lg font-bold">1. {t('book.where')}</h2>
          <AddressPicker {...addresses} />
        </Card>
        {address && !addresses.adding && (
          <Card className="flex flex-col gap-3">
            <h2 className="text-lg font-bold">2. {t('book.when')}</h2>
            {cat.error ? (
              <Notice kind="error">{t('book.notHere')}</Notice>
            ) : minutes ? (
              <SlotPicker
                key={city}
                city={city!}
                category={slug}
                minutes={minutes}
                value={start}
                onChange={setStart}
                version={version}
              />
            ) : (
              <p className="text-text-muted">{t('common.loading')}</p>
            )}
            <Field label={t('book.note')}>
              <Input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          </Card>
        )}
      </div>
      <Card className="flex flex-col gap-3 lg:sticky lg:top-24">
        <h2 className="text-lg font-bold">{cat.data ? cityName(cat.data, locale) : ''}</h2>
        <ul className="flex flex-col gap-1">
          {chosen.map((s) => (
            <li key={s.id} className="flex justify-between gap-3">
              <span>
                {picks[s.id]} × {cityName(s, locale)}
              </span>
              <span>{formatINR(s.pricePaise * picks[s.id]!)}</span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between border-t border-border pt-2 text-lg font-bold">
          <span>{t('bookings.total')}</span>
          <span>{formatINR(total)}</span>
        </p>
        <p className="text-sm text-text-muted">
          {start && <b className="block text-text">{slotLabel(start, locale)}</b>}
          {t('services.minutes', { time: duration(t, minutes) })}. {t('book.pay')} {t('book.extra')}
        </p>
        {error && <Notice kind="error">{error}</Notice>}
        <Button
          size="lg"
          block
          disabled={busy || !start || !chosen.length || addresses.adding}
          onClick={() => void book()}
        >
          {busy
            ? t('common.loading')
            : start
              ? t('book.confirm', { amount: formatINR(total) })
              : t('book.pickTime')}
        </Button>
      </Card>
    </div>
  );
}
