import {
  cityName,
  formatDateTimeIST,
  formatINR,
  type CartQuote,
  type CouponView,
} from '@nextzen/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { Notice, Row } from './bits';
import { useI18n } from './i18n';
import { useLoad } from './load';
import { Button, Field, Txt } from './ui';

/** Type a code or tap an offer. The API decides whether it counts for this cart and customer. */
export function CouponBox({
  quote,
  code,
  onCode,
}: {
  quote: CartQuote;
  code: string | null;
  onCode: (code: string | null) => void;
}) {
  const { t, locale } = useI18n();
  const [text, setText] = useState('');
  const { data: offers } = useLoad('coupons', (a) => a.get<CouponView[]>('/shop/coupons'));
  const c = code && quote.coupon?.code === code ? quote.coupon : null;
  if (c && !c.problem)
    return (
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <Notice kind="ok">
            {t('coupon.applied', { code: c.code, amount: formatINR(quote.discountPaise) })}
          </Notice>
        </View>
        <Button small variant="link" title={t('coupon.remove')} onPress={() => onCode(null)} />
      </Row>
    );
  const typed = text.trim().toUpperCase();
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <Field
            label={t('coupon.code')}
            placeholder={t('coupon.have')}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={20}
            value={text}
            onChangeText={setText}
          />
        </View>
        <Button
          variant="outline"
          title={t('coupon.use')}
          disabled={!/^[A-Z0-9]{3,20}$/.test(typed)}
          onPress={() => onCode(typed)}
        />
      </Row>
      {c?.problem && (
        <Notice kind="error">
          {t(`coupon.${c.problem}`, { amount: formatINR(c.minOrderPaise) })}
        </Notice>
      )}
      {offers?.map((o) => (
        <Row key={o.code} style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Txt size="sm" weight="600">
              {o.code} · {cityName({ nameEn: o.titleEn, nameHi: o.titleHi }, locale)}
            </Txt>
            <Txt size="sm" muted>
              {[
                o.minOrderPaise > 0 && t('coupon.minOrder', { amount: formatINR(o.minOrderPaise) }),
                o.firstOrderOnly && t('coupon.firstOrder'),
                o.endsAt && t('coupon.until', { date: formatDateTimeIST(o.endsAt, locale) }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </Txt>
          </View>
          <Button
            small
            variant="outline"
            title={t('coupon.use')}
            label={`${t('coupon.use')}: ${o.code}`}
            onPress={() => {
              setText(o.code);
              onCode(o.code);
            }}
          />
        </Row>
      ))}
    </View>
  );
}
