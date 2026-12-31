'use client';

import { LAUNCH_CITIES, type VendorProfileInput, type VendorView } from '@nextzen/shared';
import { useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { useCity } from '@/components/city-provider';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { controlClass, Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { cityName } from '@/lib/shop-utils';
import { useAction } from '@/lib/use-load';

type TextKey = Exclude<keyof VendorProfileInput, 'city'>;

export function ShopForm({
  vendor,
  onSaved,
}: {
  vendor: VendorView | null;
  onSaved: (v: VendorView) => void;
}) {
  const { t, locale } = useI18n();
  const { api, user } = useSession();
  const { city, cities } = useCity();
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [f, setF] = useState<Record<keyof VendorProfileInput, string>>({
    shopName: vendor?.shopName ?? '',
    description: vendor?.description ?? '',
    ownerName: vendor?.ownerName ?? user?.name ?? '',
    phone: (vendor?.phone ?? user?.phone ?? '').replace(/^\+91/, ''),
    city: vendor?.city ?? city.slug,
    addressLine: vendor?.addressLine ?? '',
    pincode: vendor?.pincode ?? LAUNCH_CITIES.find((c) => c.slug === city.slug)?.pincode ?? '',
    gstin: vendor?.gstin ?? '',
    fssai: vendor?.fssai ?? '',
  });
  const text = (key: TextKey, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Input {...props} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    void run(async () => {
      const r = await api.put<{ vendor: VendorView }>('/vendor', f);
      setSaved(true);
      onSaved(r.vendor);
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Field label={t('vendor.shopName')} className="sm:col-span-2">
        {text('shopName', { required: true, minLength: 3, maxLength: 100 })}
      </Field>
      <Field label={t('vendor.about')} className="sm:col-span-2">
        {text('description', { maxLength: 500 })}
      </Field>
      <Field label={t('vendor.owner')}>
        {text('ownerName', { required: true, minLength: 2, maxLength: 120, autoComplete: 'name' })}
      </Field>
      <Field label={t('auth.phoneLabel')}>
        {text('phone', { required: true, type: 'tel', inputMode: 'numeric' })}
      </Field>
      <Field label={t('vendor.address')} className="sm:col-span-2">
        {text('addressLine', { required: true, minLength: 8, maxLength: 250 })}
      </Field>
      <Field label={t('shop.city')}>
        <select
          value={f.city}
          disabled={vendor?.status === 'approved'}
          onChange={(e) => setF({ ...f, city: e.target.value })}
          className={controlClass}
        >
          {cities.map((c) => (
            <option key={c.slug} value={c.slug}>
              {cityName(c, locale)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('address.pincode')}>
        {text('pincode', {
          required: true,
          inputMode: 'numeric',
          pattern: '[1-9][0-9]{5}',
          maxLength: 6,
        })}
      </Field>
      <Field label={t('vendor.gstin')} hint={t('vendor.gstinHint')}>
        {text('gstin', { maxLength: 15 })}
      </Field>
      <Field label={t('vendor.fssai')} hint={t('vendor.fssaiHint')}>
        {text('fssai', { maxLength: 14, inputMode: 'numeric' })}
      </Field>
      <div className="flex flex-col items-start gap-2 sm:col-span-2">
        {error && <Notice kind="error">{error}</Notice>}
        {saved && vendor?.status === 'approved' && <Notice kind="ok">{t('admin.saved')}</Notice>}
        <Button disabled={busy}>{vendor ? t('common.save') : t('vendor.apply')}</Button>
      </div>
    </form>
  );
}
