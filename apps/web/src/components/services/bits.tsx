import { formatINR, type BookingStatus, type BookingView } from '@nextzen/shared';
import type { createTranslator, Locale } from '@nextzen/i18n';
import { slotDay, slotTime } from '@/lib/service-utils';
import { cityName } from '@/lib/shop-utils';
import { cn } from '@/lib/utils';

type T = ReturnType<typeof createTranslator>;

const COLOR: Record<BookingStatus, string> = {
  requested: 'bg-accent text-on-accent',
  assigned: 'bg-surface-alt text-info',
  on_the_way: 'bg-surface-alt text-info',
  in_progress: 'bg-surface-alt text-info',
  completed: 'bg-surface-alt text-success',
  cancelled: 'bg-surface-alt text-danger',
};
export function BookingChip({ t, status }: { t: T; status: BookingStatus }) {
  return (
    <span
      className={cn(
        'rounded-full px-3 py-1 text-sm font-semibold whitespace-nowrap',
        COLOR[status],
      )}
    >
      {t(`bookings.${status}`)}
    </span>
  );
}

/** "Mon, 4 Jan · 8–10 am" */
export const slotLabel = (start: string, locale: Locale) =>
  `${slotDay(start, locale)} · ${slotTime(start)}`;

/** The system writes a code instead of a sentence, so everyone reads it in their own language. */
export const bookingReason = (t: T, reason: string | null) =>
  reason === 'no_worker' ? t('bookings.noWorker') : reason;

/** What was booked, the extra charge and the total. */
export function BookingItems({ t, b, locale }: { t: T; b: BookingView; locale: Locale }) {
  return (
    <ul className="divide-y divide-border border-y border-border">
      {b.items.map((i) => (
        <li key={i.nameEn} className="flex justify-between gap-3 py-2">
          <span>
            {i.qty > 1 && <b>{i.qty} × </b>}
            {cityName(i, locale)}
          </span>
          <span>{formatINR(i.pricePaise * i.qty)}</span>
        </li>
      ))}
      {b.extraPaise > 0 && (
        <li className="flex justify-between gap-3 py-2">
          <span>{t('bookings.extra', { note: b.extraNote ?? '' })}</span>
          <span>{formatINR(b.extraPaise)}</span>
        </li>
      )}
      <li className="flex justify-between gap-3 py-2 text-lg font-bold">
        <span>{t('bookings.total')}</span>
        <span>{formatINR(b.totalPaise)}</span>
      </li>
    </ul>
  );
}
