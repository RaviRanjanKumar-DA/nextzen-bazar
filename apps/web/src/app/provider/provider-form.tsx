'use client';

import {
  LAUNCH_CITIES,
  type ProviderProfileInput,
  type ProviderView,
  type ServiceCategoryCard,
} from '@nextzen/shared';
import { useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { useCity } from '@/components/city-provider';
import { useI18n } from '@/components/i18n-provider';
import { SkillPicker } from '@/components/services/skill-picker';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { controlClass, Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { cityName } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';

type TextKey = 'name' | 'about' | 'phone' | 'addressLine' | 'pincode' | 'experienceYears';

export function ProviderForm({
  provider: p,
  onSaved,
}: {
  provider: ProviderView | null;
  onSaved: (p: ProviderView) => void;
}) {
  const { t, locale } = useI18n();
  const { api, user } = useSession();
  const { city, cities } = useCity();
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [f, setF] = useState<Record<TextKey | 'city', string>>({
    name: p?.name ?? user?.name ?? '',
    about: p?.about ?? '',
    phone: (p?.phone ?? user?.phone ?? '').replace(/^\+91/, ''),
    city: p?.city ?? city.slug,
    addressLine: p?.addressLine ?? '',
    pincode: p?.pincode ?? LAUNCH_CITIES.find((c) => c.slug === city.slug)?.pincode ?? '',
    experienceYears: String(p?.experienceYears ?? ''),
  });
  const [skills, setSkills] = useState<string[]>(p?.skills.map((s) => s.id) ?? []);
  const cats = useLoad(f.city, (a) =>
    a.get<ServiceCategoryCard[]>('/services/categories', { query: { city: f.city } }),
  );
  // Staff checked the ID for these: only they can change them.
  const locked = p?.status === 'approved';
  const text = (key: TextKey, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Input {...props} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const body: ProviderProfileInput = {
      ...f,
      experienceYears: Number(f.experienceYears),
      categoryIds: skills,
    };
    void run(async () => {
      const r = await api.put<{ provider: ProviderView }>('/provider', body);
      setSaved(true);
      onSaved(r.provider);
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Field label={t('provider.name')}>
        {text('name', {
          required: true,
          minLength: 2,
          maxLength: 120,
          autoComplete: 'name',
          disabled: locked,
        })}
      </Field>
      <Field label={t('auth.phoneLabel')}>
        {text('phone', { required: true, type: 'tel', inputMode: 'numeric' })}
      </Field>
      <fieldset className="sm:col-span-2" disabled={locked}>
        <legend className="mb-2 text-sm font-semibold">{t('provider.skills')}</legend>
        {cats.error && <Notice kind="error">{cats.error}</Notice>}
        <SkillPicker all={cats.data ?? p?.skills ?? []} value={skills} onChange={setSkills} />
      </fieldset>
      <Field label={t('provider.experience')}>
        {text('experienceYears', { required: true, type: 'number', min: 0, max: 60 })}
      </Field>
      <Field label={t('shop.city')}>
        <select
          value={f.city}
          disabled={locked}
          onChange={(e) =>
            setF({
              ...f,
              city: e.target.value,
              pincode: LAUNCH_CITIES.find((c) => c.slug === e.target.value)?.pincode ?? '',
            })
          }
          className={controlClass}
        >
          {cities.map((c) => (
            <option key={c.slug} value={c.slug}>
              {cityName(c, locale)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('provider.address')}>
        {text('addressLine', { required: true, minLength: 8, maxLength: 250 })}
      </Field>
      <Field label={t('address.pincode')}>
        {text('pincode', {
          required: true,
          inputMode: 'numeric',
          pattern: '[1-9][0-9]{5}',
          maxLength: 6,
        })}
      </Field>
      <Field label={t('provider.about')} className="sm:col-span-2">
        {text('about', { maxLength: 500 })}
      </Field>
      <div className="flex flex-col items-start gap-2 sm:col-span-2">
        {locked && <p className="text-sm text-text-muted">{t('provider.locked')}</p>}
        {error && <Notice kind="error">{error}</Notice>}
        {saved && locked && <Notice kind="ok">{t('admin.saved')}</Notice>}
        <Button disabled={busy || !skills.length}>
          {p ? t('common.save') : t('provider.apply')}
        </Button>
      </div>
    </form>
  );
}
