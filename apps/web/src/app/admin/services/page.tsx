'use client';

import type { AdminServiceCategory, ServiceInput, ServiceSettings } from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { cityName, parseRupees } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';
import { CategoryRow } from '../category-row';

const RULES = [
  ['commissionPercent', 'adminShop.commissionPercent', 0, 50],
  ['openHour', 'adminServices.openHour', 0, 22],
  ['closeHour', 'adminServices.closeHour', 2, 24],
  ['noticeHours', 'adminServices.noticeHours', 0, 72],
] as const;

function RulesForm({ initial }: { initial: ServiceSettings }) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [f, setF] = useState(() => RULES.map(([k]) => String(initial[k])));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    void run(async () => {
      await api.put(
        '/admin/services/settings',
        Object.fromEntries(RULES.map(([k], i) => [k, Number(f[i])])),
      );
      setSaved(true);
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      {RULES.map(([k, label, min, max], i) => (
        <Field
          key={k}
          label={t(label)}
          hint={k === 'commissionPercent' ? t('adminServices.commissionHint') : undefined}
        >
          <Input
            required
            type="number"
            min={min}
            max={max}
            step={k === 'commissionPercent' ? 0.1 : 1}
            value={f[i]}
            onChange={(e) => setF(f.map((v, j) => (j === i ? e.target.value : v)))}
          />
        </Field>
      ))}
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button disabled={busy}>{t('admin.save')}</Button>
        {saved && <Notice kind="ok">{t('admin.saved')}</Notice>}
        {error && <Notice kind="error">{error}</Notice>}
      </div>
    </form>
  );
}

function ServiceForm({
  categoryId,
  s,
  onSaved,
}: {
  categoryId: string;
  s: AdminServiceCategory['services'][number] | null;
  onSaved: (all: AdminServiceCategory[]) => void;
}) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, setError, run } = useAction();
  const [saved, setSaved] = useState(false);
  const first = {
    nameEn: s?.nameEn ?? '',
    nameHi: s?.nameHi ?? '',
    detailsEn: s?.detailsEn ?? '',
    detailsHi: s?.detailsHi ?? '',
    price: s ? String(s.pricePaise / 100) : '',
    minutes: String(s?.minutes ?? 60),
    sortOrder: String(s?.sortOrder ?? 500),
  };
  const [f, setF] = useState(first);
  const [isActive, setActive] = useState(s?.isActive ?? true);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const { price, ...rest } = f;
    const pricePaise = parseRupees(price);
    if (!pricePaise) return setError(t('vendor.badPrice'));
    const body: ServiceInput = {
      ...rest,
      categoryId,
      pricePaise,
      minutes: Number(f.minutes),
      sortOrder: Number(f.sortOrder),
      isActive,
    };
    void run(async () => {
      onSaved(
        s
          ? await api.put(`/admin/services/items/${s.id}`, body)
          : await api.post('/admin/services/items', body),
      );
      if (s) setSaved(true);
      else setF(first);
    });
  };
  const input = (k: keyof typeof f, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Input
      required
      {...props}
      className="min-h-9"
      value={f[k]}
      onChange={(e) => setF({ ...f, [k]: e.target.value })}
    />
  );
  return (
    <form onSubmit={submit} className="grid gap-3 py-4 sm:grid-cols-2">
      <Field label={t('adminShop.nameEn')}>
        {input('nameEn', { minLength: 2, maxLength: 100 })}
      </Field>
      <Field label={t('adminShop.nameHi')}>
        {input('nameHi', { minLength: 2, maxLength: 100, lang: 'hi' })}
      </Field>
      <Field label={t('adminServices.detailsEn')}>
        {input('detailsEn', { required: false, maxLength: 400 })}
      </Field>
      <Field label={t('adminServices.detailsHi')}>
        {input('detailsHi', { required: false, maxLength: 400, lang: 'hi' })}
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field label={t('adminServices.price')}>{input('price', { inputMode: 'decimal' })}</Field>
        <Field label={t('adminServices.minutes')}>
          {input('minutes', { type: 'number', min: 10, max: 600 })}
        </Field>
        <Field label={t('adminShop.order')}>
          {input('sortOrder', { type: 'number', min: 0, max: 999 })}
        </Field>
      </div>
      <div className="flex items-end gap-4">
        <label className="flex min-h-9 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={isActive} onChange={(e) => setActive(e.target.checked)} />
          {t('adminShop.shown')}
        </label>
        <Button size="sm" disabled={busy}>
          {s ? t('admin.save') : t('admin.add')}
        </Button>
        {saved && <Notice kind="ok">{t('admin.saved')}</Notice>}
      </div>
      {error && <Notice kind="error">{error}</Notice>}
    </form>
  );
}

export default function AdminServices() {
  const { t, locale } = useI18n();
  const { permissions } = useSession();
  const canSet = permissions.includes('settings.manage');
  const settings = useLoad(canSet ? 'settings' : null, (a) =>
    a.get<ServiceSettings>('/admin/services/settings'),
  );
  const cats = useLoad('catalog', (a) => a.get<AdminServiceCategory[]>('/admin/services/catalog'));
  const error = settings.error || cats.error;
  return (
    <div className="flex flex-col gap-4">
      {error && <Notice kind="error">{error}</Notice>}
      {settings.data && (
        <Card>
          <h2 className="mb-3 text-lg font-bold">{t('adminServices.rules')}</h2>
          <RulesForm initial={settings.data} />
        </Card>
      )}
      {cats.data && (
        <>
          <Card>
            <h2 className="mb-1 text-lg font-bold">{t('adminServices.prices')}</h2>
            <div className="divide-y divide-border">
              {cats.data.map((c) => (
                <details key={c.id}>
                  <summary className="cursor-pointer py-3 font-semibold">
                    {c.icon} {cityName(c, locale)} ({c.services.length}) ·{' '}
                    {t('adminServices.providers')}: {c.workers}
                  </summary>
                  <div className="divide-y divide-border pl-4">
                    {c.services.map((s) => (
                      <ServiceForm key={s.id} categoryId={c.id} s={s} onSaved={cats.setData} />
                    ))}
                    <div className="pt-4">
                      <h3 className="font-bold">{t('adminServices.newService')}</h3>
                      <ServiceForm categoryId={c.id} s={null} onSaved={cats.setData} />
                    </div>
                  </div>
                </details>
              ))}
            </div>
          </Card>
          <Card>
            <h2 className="mb-1 text-lg font-bold">{t('adminServices.categories')}</h2>
            <div className="divide-y divide-border">
              {cats.data.map((c) => (
                <CategoryRow
                  key={c.id}
                  base="/admin/services/categories"
                  c={c}
                  onSaved={cats.setData}
                />
              ))}
              <CategoryRow base="/admin/services/categories" c={null} onSaved={cats.setData} />
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
