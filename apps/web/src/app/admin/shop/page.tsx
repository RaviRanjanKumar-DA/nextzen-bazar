'use client';

import type { AdminCategory, ShopSettings } from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { CategoryRow } from '../category-row';
import { parseRupees } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';

const MONEY = ['deliveryPaise', 'freeDeliveryAbovePaise', 'codMaxPaise'] as const;

function SettingsForm({ initial }: { initial: ShopSettings }) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, setError, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [percent, setPercent] = useState(String(initial.commissionPercent));
  const [days, setDays] = useState(String(initial.returnDays));
  const [cod, setCod] = useState(initial.codEnabled);
  const [online, setOnline] = useState(initial.onlineEnabled);
  const [money, setMoney] = useState(() => MONEY.map((k) => String(initial[k] / 100)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const [deliveryPaise, freeDeliveryAbovePaise, codMaxPaise] = money.map(parseRupees);
    if (deliveryPaise == null || freeDeliveryAbovePaise == null || codMaxPaise == null)
      return setError(t('vendor.badPrice'));
    void run(async () => {
      await api.put('/admin/shop/settings', {
        commissionPercent: Number(percent),
        codEnabled: cod,
        onlineEnabled: online,
        deliveryPaise,
        freeDeliveryAbovePaise,
        codMaxPaise,
        returnDays: Number(days),
      });
      setSaved(true);
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <Field label={t('adminShop.commissionPercent')} hint={t('adminShop.commissionHint')}>
        <Input
          required
          type="number"
          min={0}
          max={50}
          step={0.1}
          value={percent}
          onChange={(e) => setPercent(e.target.value)}
        />
      </Field>
      <Field label={t('adminOffers.returnDays')}>
        <Input
          required
          type="number"
          min={1}
          max={30}
          value={days}
          onChange={(e) => setDays(e.target.value)}
        />
      </Field>
      {MONEY.map((k, i) => (
        <Field key={k} label={t(`adminShop.${k}`)}>
          <Input
            required
            inputMode="decimal"
            value={money[i]}
            onChange={(e) => setMoney(money.map((m, j) => (j === i ? e.target.value : m)))}
          />
        </Field>
      ))}
      <label className="flex items-center gap-2 font-semibold sm:col-span-2">
        <input
          type="checkbox"
          className="size-5"
          checked={cod}
          onChange={(e) => setCod(e.target.checked)}
        />
        {t('adminShop.codEnabled')}
      </label>
      <label className="flex items-center gap-2 font-semibold sm:col-span-2">
        <input
          type="checkbox"
          className="size-5"
          checked={online}
          onChange={(e) => setOnline(e.target.checked)}
        />
        {t('adminPay.onlineEnabled')}
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button disabled={busy}>{t('admin.save')}</Button>
        {saved && <Notice kind="ok">{t('admin.saved')}</Notice>}
        {error && <Notice kind="error">{error}</Notice>}
      </div>
    </form>
  );
}

export default function AdminShopPage() {
  const { t } = useI18n();
  const { permissions } = useSession();
  const canSet = permissions.includes('settings.manage');
  const settings = useLoad(canSet ? 'settings' : null, (a) =>
    a.get<ShopSettings>('/admin/shop/settings'),
  );
  const cats = useLoad('categories', (a) => a.get<AdminCategory[]>('/admin/shop/categories'));
  const error = settings.error || cats.error;
  return (
    <div className="flex flex-col gap-4">
      {error && <Notice kind="error">{error}</Notice>}
      {settings.data && (
        <Card>
          <h2 className="mb-3 text-lg font-bold">{t('adminShop.moneyRules')}</h2>
          <SettingsForm initial={settings.data} />
        </Card>
      )}
      {cats.data && (
        <Card>
          <h2 className="mb-1 text-lg font-bold">{t('shop.categories')}</h2>
          <div className="divide-y divide-border">
            {cats.data.map((c) => (
              <CategoryRow
                withReturns
                key={c.id}
                base="/admin/shop/categories"
                c={c}
                onSaved={cats.setData}
              />
            ))}
            <CategoryRow
              withReturns
              base="/admin/shop/categories"
              c={null}
              onSaved={cats.setData}
            />
          </div>
        </Card>
      )}
    </div>
  );
}
