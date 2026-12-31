'use client';

import { formatINR, type AdminCoupon, type CouponInput } from '@nextzen/shared';
import { useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { controlClass, Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { fromIstInput, toIstInput } from '@/lib/ist-input';
import { cityName, parseRupees } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';

const rupees = (paise: number | null | undefined) => (paise ? String(paise / 100) : '');

function CouponForm({
  c,
  onSaved,
}: {
  c: AdminCoupon | null;
  onSaved: (a: AdminCoupon[]) => void;
}) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, setError, run } = useAction();
  const first = {
    code: c?.code ?? '',
    titleEn: c?.titleEn ?? '',
    titleHi: c?.titleHi ?? '',
    value: c ? (c.kind === 'flat' ? rupees(c.value) : String(c.value)) : '',
    max: rupees(c?.maxDiscountPaise),
    min: rupees(c?.minOrderPaise),
    startsAt: toIstInput(c?.startsAt),
    endsAt: toIstInput(c?.endsAt),
    maxUses: c?.maxUses ? String(c.maxUses) : '',
    perCustomer: String(c?.perCustomer ?? 1),
  };
  const [f, setF] = useState(first);
  const [kind, setKind] = useState<'percent' | 'flat'>(c?.kind ?? 'percent');
  const [on, setOn] = useState({
    firstOrderOnly: c?.firstOrderOnly ?? false,
    isPublic: c?.isPublic ?? true,
    isActive: c?.isActive ?? true,
  });
  const text = (key: keyof typeof f, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Input {...props} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = kind === 'flat' ? parseRupees(f.value) : Number(f.value);
    const max = kind === 'flat' || !f.max ? null : parseRupees(f.max);
    const min = parseRupees(f.min || '0');
    if (value === null || min === null || (kind === 'percent' && max === null))
      return setError(t('vendor.badPrice'));
    const body: CouponInput = {
      code: f.code,
      titleEn: f.titleEn,
      titleHi: f.titleHi,
      kind,
      value,
      maxDiscountPaise: max,
      minOrderPaise: min,
      startsAt: fromIstInput(f.startsAt),
      endsAt: fromIstInput(f.endsAt),
      maxUses: f.maxUses ? Number(f.maxUses) : null,
      perCustomer: Number(f.perCustomer),
      ...on,
    };
    void run(async () => {
      const url = '/admin/shop/coupons';
      onSaved(c ? await api.put(`${url}/${c.id}`, body) : await api.post(url, body));
      if (!c) setF(first);
    });
  };
  const check = (key: keyof typeof on, label: string) => (
    <label className="flex items-center gap-2">
      <input
        type="checkbox"
        className="size-5"
        checked={on[key]}
        onChange={(e) => setOn({ ...on, [key]: e.target.checked })}
      />
      {label}
    </label>
  );
  return (
    <form onSubmit={submit} className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-3">
      <Field label={t('coupon.code')}>
        {text('code', { required: true, pattern: '[A-Za-z0-9]{3,20}', className: 'uppercase' })}
      </Field>
      <Field label={t('adminOffers.titleEn')}>
        {text('titleEn', { required: true, minLength: 3, maxLength: 100 })}
      </Field>
      <Field label={t('adminOffers.titleHi')}>
        {text('titleHi', { required: true, minLength: 3, maxLength: 100, lang: 'hi' })}
      </Field>
      <Field label={t('adminOffers.kind')}>
        <select
          className={controlClass}
          value={kind}
          onChange={(e) => setKind(e.target.value as typeof kind)}
        >
          <option value="percent">{t('adminOffers.percent')}</option>
          <option value="flat">{t('adminOffers.flat')}</option>
        </select>
      </Field>
      <Field label={t(kind === 'flat' ? 'adminOffers.valueFlat' : 'adminOffers.valuePercent')}>
        {text('value', { required: true, inputMode: 'decimal' })}
      </Field>
      {kind === 'percent' && (
        <Field label={t('adminOffers.max')}>
          {text('max', { required: true, inputMode: 'decimal' })}
        </Field>
      )}
      <Field label={t('adminOffers.min')}>{text('min', { inputMode: 'decimal' })}</Field>
      <Field label={t('adminOffers.starts')}>{text('startsAt', { type: 'datetime-local' })}</Field>
      <Field label={t('adminOffers.ends')}>{text('endsAt', { type: 'datetime-local' })}</Field>
      <Field label={t('adminOffers.maxUses')}>{text('maxUses', { type: 'number', min: 1 })}</Field>
      <Field label={t('adminOffers.perCustomer')}>
        {text('perCustomer', { required: true, type: 'number', min: 1, max: 100 })}
      </Field>
      <div className="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-full">
        {check('firstOrderOnly', t('adminOffers.first'))}
        {check('isPublic', t('adminOffers.public'))}
        {check('isActive', t('adminOffers.active'))}
      </div>
      <div className="flex items-center gap-3 sm:col-span-full">
        <Button disabled={busy}>{c ? t('admin.save') : t('admin.add')}</Button>
        {error && <Notice kind="error">{error}</Notice>}
      </div>
    </form>
  );
}

export default function AdminCoupons() {
  const { t, locale } = useI18n();
  const { data, setData, error } = useLoad('coupons', (a) =>
    a.get<AdminCoupon[]>('/admin/shop/coupons'),
  );
  return (
    <div className="flex flex-col gap-4">
      <p className="text-text-muted">{t('adminOffers.whoPays')}</p>
      {error && <Notice kind="error">{error}</Notice>}
      <Card>
        <h2 className="text-lg font-bold">{t('adminOffers.newCoupon')}</h2>
        <CouponForm c={null} onSaved={setData} />
      </Card>
      {data?.map((c) => (
        <Card key={c.id}>
          <details>
            <summary className="cursor-pointer">
              <b>{c.code}</b> · {cityName({ nameEn: c.titleEn, nameHi: c.titleHi }, locale)}
              {!c.isActive && <b className="text-danger"> · {t('adminOffers.off')}</b>}
              <span className="block text-sm text-text-muted">
                {t('adminOffers.uses', { count: c.uses, amount: formatINR(c.givenPaise) })}
              </span>
            </summary>
            <CouponForm c={c} onSaved={setData} />
          </details>
        </Card>
      ))}
    </div>
  );
}
