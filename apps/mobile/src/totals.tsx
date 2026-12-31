import { formatINR, type CartQuote } from '@nextzen/shared';
import { View } from 'react-native';
import { Line } from './bits';
import { useI18n } from './i18n';
import { useTheme } from './theme';
import { Txt } from './ui';

export function Totals({ quote }: { quote: CartQuote }) {
  const { t } = useI18n();
  const { c } = useTheme();
  const saved = quote.mrpPaise - quote.subtotalPaise;
  return (
    <View style={{ gap: 6 }}>
      <Line label={t('cart.items')} value={formatINR(quote.subtotalPaise)} />
      <Line
        label={t('cart.delivery')}
        value={quote.deliveryPaise ? formatINR(quote.deliveryPaise) : t('cart.free')}
        color={quote.deliveryPaise ? undefined : c.success}
      />
      {quote.discountPaise > 0 && (
        <Line
          label={t('coupon.discount', { code: quote.coupon?.code ?? '' })}
          value={`− ${formatINR(quote.discountPaise)}`}
          color={c.success}
        />
      )}
      <Line bold label={t('cart.total')} value={formatINR(quote.totalPaise)} />
      {saved > 0 && (
        <Txt size="sm" weight="600" color={c.success}>
          {t('cart.youSave', { amount: formatINR(saved) })}
        </Txt>
      )}
    </View>
  );
}
