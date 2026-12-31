'use client';

import {
  formatDateTimeIST,
  formatINR,
  type AppliedCoupon,
  type CartQuote,
  type CouponView,
} from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { cityName } from '@/lib/shop-utils';
import { useLoad } from '@/lib/use-load';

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
  const c = quote.coupon?.code === code ? quote.coupon : null;
  const why = (x: AppliedCoupon) =>
    x.problem && t(`coupon.${x.problem}`, { amount: formatINR(x.minOrderPaise) });

  if (code && c && !c.problem)
    return (
      <div className="flex items-center justify-between gap-2 rounded-md bg-surface-alt p-3">
        <Notice kind="ok">
          {t('coupon.applied', { code, amount: formatINR(quote.discountPaise) })}
        </Notice>
        <Button size="sm" variant="ghost" onClick={() => onCode(null)}>
          {t('coupon.remove')}
        </Button>
      </div>
    );
  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex gap-2"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          onCode(text.trim().toUpperCase());
        }}
      >
        <Input
          required
          pattern="\s*[A-Za-z0-9]{3,20}\s*"
          autoCapitalize="characters"
          aria-label={t('coupon.code')}
          placeholder={t('coupon.have')}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button variant="outline">{t('coupon.use')}</Button>
      </form>
      {c?.problem && <Notice kind="error">{why(c)}</Notice>}
      {!!offers?.length && (
        <ul aria-label={t('coupon.offers')} className="flex flex-col gap-2">
          {offers.map((o) => (
            <li
              key={o.code}
              className="flex items-center justify-between gap-2 rounded-md border border-dashed border-border p-2"
            >
              <span className="text-sm">
                <b>{o.code}</b> · {cityName({ nameEn: o.titleEn, nameHi: o.titleHi }, locale)}
                <span className="block text-text-muted">
                  {[
                    o.minOrderPaise > 0 &&
                      t('coupon.minOrder', { amount: formatINR(o.minOrderPaise) }),
                    o.firstOrderOnly && t('coupon.firstOrder'),
                    o.endsAt && t('coupon.until', { date: formatDateTimeIST(o.endsAt, locale) }),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </span>
              <Button
                size="sm"
                variant="ghost"
                aria-label={`${t('coupon.use')}: ${o.code}`}
                onClick={() => {
                  setText(o.code);
                  onCode(o.code);
                }}
              >
                {t('coupon.use')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
