import { slotDay, slotTime, type ServiceSlot } from '@nextzen/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { Choice, Waiting } from './bits';
import { useI18n } from './i18n';
import { useLoad } from './load';
import { Txt } from './ui';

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
  const { data, error, reload } = useLoad(`${city}-${category}-${minutes}-${version}`, (a) =>
    a.get<ServiceSlot[]>('/services/slots', { query: { city, category, minutes } }),
  );
  if (!data) return <Waiting error={error} retry={reload} />;
  if (!data.some((s) => s.free)) return <Txt weight="600">{t('book.noSlots')}</Txt>;
  const days = new Map<string, ServiceSlot[]>();
  for (const s of data) {
    const d = slotDay(s.start, locale);
    days.set(d, [...(days.get(d) ?? []), s]);
  }
  const names = [...days.keys()];
  const hasFree = (d: string) => days.get(d)!.some((s) => s.free);
  const shown = day && days.has(day) ? day : names.find(hasFree)!;
  return (
    <View style={{ gap: 12 }}>
      <Choice
        scroll
        options={names.map((d) => ({ value: d, label: d, off: !hasFree(d) }))}
        value={shown}
        onChange={(d) => {
          setDay(d);
          onChange(null);
        }}
      />
      <Txt size="sm" muted>
        {t('book.whenText')}
      </Txt>
      <Choice
        options={days.get(shown)!.map((s) => ({
          value: s.start,
          label: s.free ? slotTime(s.start) : `${slotTime(s.start)} · ${t('book.full')}`,
          off: !s.free,
        }))}
        value={value}
        onChange={onChange}
      />
    </View>
  );
}
