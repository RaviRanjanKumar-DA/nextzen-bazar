'use client';

import {
  BOOKING_FLOW,
  canChangeBooking,
  formatINR,
  OPEN_BOOKING,
  telLink,
  type BookingView,
} from '@nextzen/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { WorkerPhoto } from '@/components/services/worker-photo';
import { RateForm } from '@/components/rate-form';
import { useSession } from '@/components/session-provider';
import { BookingChip, BookingItems, bookingReason, slotLabel } from '@/components/services/bits';
import { SlotPicker } from '@/components/services/slot-picker';
import { Rating } from '@/components/shop/bits';
import { ReasonForm } from '@/components/shop/reason-form';
import { Steps } from '@/components/steps';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { cityName } from '@/lib/shop-utils';
import { useAction, useLoad, useLoggedIn } from '@/lib/use-load';
import { cn } from '@/lib/utils';

const REFRESH_MS = 15_000;

export function BookingDetail({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  useLoggedIn();
  const load = useLoad(id, (a) => a.get<BookingView>(`/bookings/${id}`));
  const { data: b, setData, error, reload } = load;
  const act = useAction();
  const [asking, setAsking] = useState<'cancel' | 'time' | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [fresh, setFresh] = useState(false);
  useEffect(() => setFresh(new URLSearchParams(location.search).has('new')), []);

  // Live status until the work is finished (paused in a background tab).
  const open = !!b && OPEN_BOOKING.includes(b.status);
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => !document.hidden && void reload(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [open, reload]);

  if (!b)
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        {error ? <Notice kind="error">{error}</Notice> : <p>{t('common.loading')}</p>}
      </div>
    );
  const at = (BOOKING_FLOW as readonly string[]).indexOf(b.status);
  const canChange = canChangeBooking(b.status);
  const w = b.worker;
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <Link href="/bookings" className={cn(buttonVariants({ variant: 'link' }), 'self-start')}>
        ← {t('bookings.title')}
      </Link>
      {fresh && b.status === 'requested' && <Notice kind="ok">{t('bookings.thanks')}</Notice>}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">
            {b.category.icon} {cityName(b.category, locale)}
          </h1>
          <p className="text-text-muted">
            {b.number} · {t('bookings.arrives')}: <b>{slotLabel(b.slotStart, locale)}</b>
          </p>
        </div>
        <BookingChip t={t} status={b.status} />
      </header>

      {at >= 0 ? (
        <Card>
          <Steps
            at={at}
            steps={BOOKING_FLOW.map((k, i) => ({
              key: k,
              label: t(`bookings.${k}`),
              // A job can go back and be taken again: the latest time counts.
              time: i <= at ? b.events.filter((e) => e.status === k).at(-1)?.createdAt : undefined,
            }))}
          />
        </Card>
      ) : (
        <Card className="flex flex-col items-start gap-3">
          <p className="font-semibold">
            {b.statusReason === 'no_worker' ? t('bookings.noWorker') : t('bookings.cancelledText')}
          </p>
          {b.statusReason && b.statusReason !== 'no_worker' && (
            <p className="text-text-muted">{bookingReason(t, b.statusReason)}</p>
          )}
          <Link href={`/services/${b.category.slug}`} className={buttonVariants({ size: 'sm' })}>
            {t('bookings.bookAgain')}
          </Link>
        </Card>
      )}

      {b.finishCode && (
        <Card className="flex items-center justify-between gap-4 bg-surface-alt">
          <p>
            <span className="font-bold">{t('bookings.code')}</span>
            <span className="block text-sm text-text-muted">
              {t('bookings.codeText', { amount: formatINR(b.totalPaise) })}
            </span>
          </p>
          <span className="text-3xl font-extrabold tracking-widest">{b.finishCode}</span>
        </Card>
      )}

      {b.status === 'requested' && <p className="text-text-muted">{t('bookings.requestedText')}</p>}
      {w && b.status !== 'cancelled' && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          {w.photoId && <WorkerPhoto id={w.photoId} name={w.name} />}
          <div className="flex-1">
            <h2 className="text-sm text-text-muted">{t('bookings.yourWorker')}</h2>
            <p className="flex items-center gap-2 text-lg font-bold">
              {w.name} <Rating t={t} value={w.rating} count={w.ratingCount} />
            </p>
            {w.experienceYears > 0 && (
              <p className="text-sm text-text-muted">
                {t('bookings.experience', { count: w.experienceYears })}
              </p>
            )}
          </div>
          {w.phone && (
            <a href={telLink(w.phone)} className={buttonVariants({ variant: 'outline' })}>
              📞 {t('bookings.call')}
            </a>
          )}
          {b.status === 'completed' && (
            <div className="w-full border-t border-border pt-3">
              {b.rating ? (
                <p className="text-success">{t('orders.youRated', { rating: b.rating })}</p>
              ) : (
                <RateForm
                  label={t('bookings.rate')}
                  onSend={async (r) =>
                    setData(await api.post<BookingView>(`/bookings/${b.id}/review`, r))
                  }
                />
              )}
            </div>
          )}
        </Card>
      )}

      <Card className="flex flex-col gap-2">
        <BookingItems t={t} b={b} locale={locale} />
        <p className="text-sm text-text-muted">
          {t(`orders.pay_${b.paymentStatus}`)}
          {open && ` · ${t('book.pay')}`}
        </p>
      </Card>
      <Card>
        <h2 className="mb-1 font-bold">{t('bookings.visit')}</h2>
        <p>
          {b.visit.name}, {formatPhone(b.visit.phone)}
        </p>
        <p className="text-text-muted">
          {b.visit.address} {b.visit.pincode}
        </p>
        {b.note && <p className="mt-1 text-sm text-text-muted">“{b.note}”</p>}
      </Card>

      {act.error && <Notice kind="error">{act.error}</Notice>}
      {canChange && !asking && (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setAsking('time')}>
            {t('bookings.changeTime')}
          </Button>
          <Button variant="ghost" onClick={() => setAsking('cancel')}>
            {t('bookings.cancel')}
          </Button>
        </div>
      )}
      {canChange && asking === 'time' && (
        <TimeForm
          b={b}
          start={start}
          setStart={setStart}
          busy={act.busy}
          onCancel={() => setAsking(null)}
          onSave={() =>
            void act.run(async () => {
              setData(
                await api.post<BookingView>(`/bookings/${b.id}/reschedule`, { slotStart: start }),
              );
              setAsking(null);
              setStart(null);
            })
          }
        />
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
    </div>
  );
}

function TimeForm({
  b,
  start,
  setStart,
  busy,
  onSave,
  onCancel,
}: {
  b: BookingView;
  start: string | null;
  setStart: (s: string | null) => void;
  busy: boolean;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="font-bold">{t('bookings.changeTime')}</h2>
      <SlotPicker
        city={b.city}
        category={b.category.slug}
        minutes={b.minutes}
        value={start}
        onChange={setStart}
      />
      <p className="text-sm text-text-muted">{t('bookings.changeText')}</p>
      <div className="flex gap-2">
        <Button disabled={busy || !start} onClick={onSave}>
          {t('bookings.saveTime')}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          {t('common.back')}
        </Button>
      </div>
    </Card>
  );
}
