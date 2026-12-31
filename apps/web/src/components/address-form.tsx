'use client';

import { LAUNCH_CITIES, type AddressInput, type AddressView } from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { formatPhone } from '@/lib/auth-utils';
import { cityName } from '@/lib/shop-utils';
import { useAction } from '@/lib/use-load';
import { useCity } from './city-provider';
import { useI18n } from './i18n-provider';
import { useSession } from './session-provider';
import { Button } from './ui/button';
import { controlClass, Field } from './ui/field';
import { Input } from './ui/input';
import { Notice } from './ui/notice';

const pinOf = (city: string) => LAUNCH_CITIES.find((c) => c.slug === city)?.pincode ?? '';

export function AddressForm({
  address,
  onSaved,
  onCancel,
}: {
  address?: AddressView;
  onSaved: (a: AddressView) => void;
  onCancel?: () => void;
}) {
  const { t, locale } = useI18n();
  const { api, user } = useSession();
  const { city, cities } = useCity();
  const { busy, error, run } = useAction();
  const [f, setF] = useState<AddressInput>({
    type: address?.type ?? 'home',
    name: address?.name ?? user?.name ?? '',
    phone: (address?.phone ?? user?.phone ?? '').replace(/^\+91/, ''),
    line1: address?.line1 ?? '',
    line2: address?.line2 ?? '',
    landmark: address?.landmark ?? '',
    city: address?.city ?? city.slug,
    pincode: address?.pincode ?? pinOf(city.slug),
    isDefault: address?.isDefault ?? false,
  });
  const set = (v: Partial<AddressInput>) => setF((old) => ({ ...old, ...v }));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () =>
      onSaved(
        address
          ? await api.put<AddressView>(`/addresses/${address.id}`, f)
          : await api.post<AddressView>('/addresses', f),
      ),
    );
  };
  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
      <Field label={t('address.name')}>
        <Input
          required
          minLength={2}
          maxLength={120}
          autoComplete="name"
          value={f.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </Field>
      <Field label={t('auth.phoneLabel')}>
        <Input
          required
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={f.phone}
          onChange={(e) => set({ phone: e.target.value })}
        />
      </Field>
      <Field label={t('address.line1')} className="sm:col-span-2">
        <Input
          required
          minLength={5}
          maxLength={200}
          autoComplete="address-line1"
          value={f.line1}
          onChange={(e) => set({ line1: e.target.value })}
        />
      </Field>
      <Field label={t('address.landmark')} className="sm:col-span-2">
        <Input
          maxLength={120}
          value={f.landmark ?? ''}
          onChange={(e) => set({ landmark: e.target.value })}
        />
      </Field>
      <Field label={t('shop.city')}>
        <select
          value={f.city}
          onChange={(e) => set({ city: e.target.value, pincode: pinOf(e.target.value) })}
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
        <Input
          required
          inputMode="numeric"
          pattern="[1-9][0-9]{5}"
          maxLength={6}
          autoComplete="postal-code"
          value={f.pincode}
          onChange={(e) => set({ pincode: e.target.value })}
        />
      </Field>
      <fieldset className="flex flex-wrap items-center gap-4 sm:col-span-2">
        <legend className="sr-only">{t('address.type')}</legend>
        {(['home', 'work', 'other'] as const).map((k) => (
          <label key={k} className="flex min-h-9 items-center gap-2">
            <input
              type="radio"
              name="address-type"
              checked={f.type === k}
              onChange={() => set({ type: k })}
              className="size-4"
            />
            {t(`address.${k}`)}
          </label>
        ))}
      </fieldset>
      {error && (
        <div className="sm:col-span-2">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button disabled={busy}>{t('address.save')}</Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
      </div>
    </form>
  );
}

export function AddressText({ a }: { a: AddressView }) {
  const { t } = useI18n();
  return (
    <span className="min-w-0">
      <span className="font-semibold">{a.name}</span>{' '}
      <span className="rounded-sm bg-surface-alt px-1.5 text-xs">{t(`address.${a.type}`)}</span>
      <span className="block text-text-muted">
        {[a.line1, a.line2, a.landmark, a.cityName].filter(Boolean).join(', ')} {a.pincode}
      </span>
      <span className="block text-text-muted">{formatPhone(a.phone)}</span>
    </span>
  );
}
