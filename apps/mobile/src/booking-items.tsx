import { cityName, formatINR, type BookingView } from '@nextzen/shared';
import { View } from 'react-native';
import { Line } from './bits';
import { useI18n } from './i18n';

/** What was booked, the extra charge and the total. */
export function BookingItems({ b }: { b: BookingView }) {
  const { t, locale } = useI18n();
  return (
    <View style={{ gap: 4 }}>
      {b.items.map((i) => (
        <Line
          key={i.nameEn}
          label={i.qty > 1 ? `${i.qty} × ${cityName(i, locale)}` : cityName(i, locale)}
          value={formatINR(i.pricePaise * i.qty)}
        />
      ))}
      {b.extraPaise > 0 && (
        <Line
          label={t('bookings.extra', { note: b.extraNote ?? '' })}
          value={formatINR(b.extraPaise)}
        />
      )}
      <Line bold label={t('bookings.total')} value={formatINR(b.totalPaise)} />
    </View>
  );
}
