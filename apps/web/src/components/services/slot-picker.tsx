'use client';

import type { ServiceSlot } from '@nextzen/shared';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Notice } from '@/components/ui/notice';
import { slotDay, slotTime } from '@/lib/service-utils';
import { useLoad } from '@/lib/use-load';
import { cn } from '@/lib/utils';

/** Day first, then an arrival time. Change `version` to load the free times again. */
export function SlotPicker({
  city,
  category,
  minutes,
  value,
  onChange,
  version = 0,
}: {
  city: string;
  category: string;
  minutes: number;
  value: string | null;
  onChange: (start: string | null) => void;
  version?: number;
}) {
  const { t, locale } = useI18n();
  const [day, setDay] = useState<string | null>(null);
  const { data, error } = useLoad(`${city}-${category}-${minutes}-${version}`, (a) =>
    a.get<ServiceSlot[]>('/services/slots', { query: { city, category, minutes } }),
  );
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return <p className="text-text-muted">{t('common.loading')}</p>;
  if (!data.some((s) => s.free)) return <p className="font-semibold">{t('book.noSlots')}</p>;

  const days = new Map<string, ServiceSlot[]>();
  for (const s of data) {
    const d = slotDay(s.start, locale);
    days.set(d, [...(days.get(d) ?? []), s]);
  }
  const names = [...days.keys()];
  const shown = day && days.has(day) ? day : names.find((d) => days.get(d)!.some((s) => s.free))!;
  const pill = (on: boolean) =>
    cn(
      'min-h-11 rounded-md border px-3 font-semibold whitespace-nowrap disabled:opacity-45',
      on ? 'border-primary bg-primary text-on-primary' : 'border-border hover:bg-surface-alt',
    );
  return (
    <div className="flex flex-col gap-3">
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
        {names.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === shown}
            disabled={!days.get(d)!.some((s) => s.free)}
            className={pill(d === shown)}
            onClick={() => {
              setDay(d);
              onChange(null);
            }}
          >
            {d}
          </button>
        ))}
      </div>
      <p className="text-sm text-text-muted">{t('book.whenText')}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {days.get(shown)!.map((s) => (
          <button
            key={s.start}
            type="button"
            aria-pressed={s.start === value}
            disabled={!s.free}
            className={pill(s.start === value)}
            onClick={() => onChange(s.start)}
          >
            {slotTime(s.start)}
            {!s.free && ` · ${t('book.full')}`}
          </button>
        ))}
      </div>
    </div>
  );
}
