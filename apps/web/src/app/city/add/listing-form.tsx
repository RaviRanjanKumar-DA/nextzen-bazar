'use client';

import type { OwnListingInput, OwnListingOptions, OwnListingView } from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { useCity } from '@/components/city-provider';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { controlClass, Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { GROUP_LABELS, localName } from '@/lib/directory';
import { useAction } from '@/lib/use-load';

export function ListingForm({
  listing: l,
  options,
  onSaved,
  onCancel,
}: {
  listing?: OwnListingView;
  options: OwnListingOptions;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const { t, locale } = useI18n();
  const { api, user } = useSession();
  const { city } = useCity();
  const { busy, error, run } = useAction();
  const [confirmed, setConfirmed] = useState(false);
  const [f, setF] = useState({
    name: l?.name ?? '',
    city: l?.city.slug ?? options.cities.find((c) => c.slug === city.slug)?.slug ?? '',
    category: l?.category.slug ?? '',
    area: l?.areaEn ?? '',
    address: l?.address ?? '',
    pincode: l?.pincode ?? '',
    phone: (l?.phone ?? user?.phone ?? '').replace(/^\+91/, ''),
  });
  const [location, setLocation] = useState(
    l && l.lat !== null && l.lng !== null ? { lat: l.lat, lng: l.lng } : null,
  );
  const [gps, setGps] = useState<'idle' | 'busy' | 'failed'>('idle');
  const set = (patch: Partial<typeof f>) => setF((old) => ({ ...old, ...patch }));
  const areas = options.cities.find((c) => c.slug === f.city)?.areas ?? [];
  const groups = [...new Set(options.categories.map((c) => c.group))];

  const locate = () => {
    if (location) return setLocation(null);
    if (!navigator.geolocation) return setGps('failed');
    setGps('busy');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setGps('idle');
        setLocation({
          lat: Number(coords.latitude.toFixed(6)),
          lng: Number(coords.longitude.toFixed(6)),
        });
      },
      () => setGps('failed'),
      { timeout: 10_000, enableHighAccuracy: true },
    );
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body: OwnListingInput = { ...f, area: f.area || undefined, location, confirmed: true };
    void run(() =>
      l ? api.put(`/my/listings/${l.id}`, body) : api.post('/my/listings', body),
    ).then((ok) => ok && onSaved());
  };

  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Field label={t('directory.addName')} className="sm:col-span-2">
        <Input
          required
          minLength={3}
          maxLength={120}
          value={f.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </Field>
      <Field label={t('directory.category')} className="sm:col-span-2">
        <select
          required
          value={f.category}
          onChange={(e) => set({ category: e.target.value })}
          className={controlClass}
        >
          <option value="">{t('directory.chooseType')}</option>
          {groups.map((g) => (
            <optgroup key={g} label={t(GROUP_LABELS[g])}>
              {options.categories
                .filter((c) => c.group === g)
                .map((c) => (
                  <option key={c.slug} value={c.slug}>
                    {localName(c, locale)}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </Field>
      <Field label={t('shop.city')}>
        <select
          required
          value={f.city}
          onChange={(e) => set({ city: e.target.value, area: '' })}
          className={controlClass}
        >
          <option value="">{t('directory.chooseCity')}</option>
          {options.cities.map((c) => (
            <option key={c.slug} value={c.slug}>
              {localName(c, locale)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('directory.area')}>
        <select
          value={f.area}
          onChange={(e) => set({ area: e.target.value })}
          className={controlClass}
        >
          <option value="">{t('directory.areaOther')}</option>
          {areas.map((a) => (
            <option key={a.nameEn} value={a.nameEn}>
              {localName(a, locale)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('directory.fullAddress')} className="sm:col-span-2">
        <Input
          required
          minLength={8}
          maxLength={250}
          value={f.address}
          onChange={(e) => set({ address: e.target.value })}
        />
      </Field>
      <Field label={t('address.pincode')}>
        <Input
          required
          inputMode="numeric"
          pattern="[1-9][0-9]{5}"
          maxLength={6}
          value={f.pincode}
          onChange={(e) => set({ pincode: e.target.value })}
        />
      </Field>
      <Field label={t('directory.publicPhone')} hint={t('directory.publicPhoneHint')}>
        <Input
          required
          type="tel"
          inputMode="numeric"
          value={f.phone}
          onChange={(e) => set({ phone: e.target.value })}
        />
      </Field>
      <div className="flex flex-col items-start gap-1 sm:col-span-2">
        <Button
          type="button"
          size="sm"
          variant={location ? 'accent' : 'outline'}
          aria-pressed={!!location}
          disabled={gps === 'busy'}
          onClick={locate}
        >
          <span aria-hidden>📍</span>
          {gps === 'busy'
            ? t('directory.locating')
            : t(location ? 'directory.locationAdded' : 'directory.shareLocation')}
        </Button>
        <p className="text-sm text-text-muted">{t('directory.locationHint')}</p>
        {gps === 'failed' && <Notice kind="error">{t('directory.locationDenied')}</Notice>}
      </div>
      <label className="flex items-start gap-3 sm:col-span-2">
        <input
          type="checkbox"
          required
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          className="mt-1 size-5 shrink-0 accent-primary"
        />
        <span>{t('directory.addConfirm')}</span>
      </label>
      <div className="flex flex-col items-start gap-2 sm:col-span-2">
        {l && <p className="text-sm text-text-muted">{t('directory.editNote')}</p>}
        {error && <Notice kind="error">{error}</Notice>}
        <div className="flex gap-2">
          <Button disabled={busy}>{t('directory.addSubmit')}</Button>
          {onCancel && (
            <Button type="button" variant="ghost" onClick={onCancel}>
              {t('common.cancel')}
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
