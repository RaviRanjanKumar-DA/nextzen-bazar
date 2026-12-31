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
import { parseRupees } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';

const MONEY = ['deliveryPaise', 'freeDeliveryAbovePaise', 'codMaxPaise'] as const;

function SettingsForm({ initial }: { initial: ShopSettings }) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, setError, run } = useAction();
  const [saved, setSaved] = useState(false);
  const [percent, setPercent] = useState(String(initial.commissionPercent));
  const [cod, setCod] = useState(initial.codEnabled);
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
        deliveryPaise,
        freeDeliveryAbovePaise,
        codMaxPaise,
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
      <div className="flex items-center gap-3 sm:col-span-2">
        <Button disabled={busy}>{t('admin.save')}</Button>
        {saved && <Notice kind="ok">{t('admin.saved')}</Notice>}
        {error && <Notice kind="error">{error}</Notice>}
      </div>
    </form>
  );
}

function CategoryRow({
  c,
  onSaved,
}: {
  c: AdminCategory | null;
  onSaved: (all: AdminCategory[]) => void;
}) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const first = {
    icon: c?.icon ?? '🛍️',
    nameEn: c?.nameEn ?? '',
    nameHi: c?.nameHi ?? '',
    sortOrder: c?.sortOrder ?? 500,
    isActive: c?.isActive ?? true,
  };
  const [f, setF] = useState(first);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      onSaved(
        c
          ? await api.put<AdminCategory[]>(`/admin/shop/categories/${c.id}`, f)
          : await api.post<AdminCategory[]>('/admin/shop/categories', f),
      );
      if (!c) setF(first);
    });
  };
  const input = 'min-h-9';
  return (
    <form
      onSubmit={submit}
      className="grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2 py-2 sm:grid-cols-[3.5rem_1fr_1fr_5rem_auto_auto]"
    >
      <Input
        required
        className={input}
        aria-label={t('adminShop.icon')}
        value={f.icon}
        onChange={(e) => setF({ ...f, icon: e.target.value })}
      />
      <Input
        required
        minLength={2}
        className={input}
        aria-label={t('adminShop.nameEn')}
        placeholder={t('adminShop.nameEn')}
        value={f.nameEn}
        onChange={(e) => setF({ ...f, nameEn: e.target.value })}
      />
      <Input
        required
        minLength={2}
        lang="hi"
        className={input}
        aria-label={t('adminShop.nameHi')}
        placeholder={t('adminShop.nameHi')}
        value={f.nameHi}
        onChange={(e) => setF({ ...f, nameHi: e.target.value })}
      />
      <Input
        required
        type="number"
        min={0}
        max={999}
        className={input}
        aria-label={t('adminShop.order')}
        title={t('adminShop.order')}
        value={f.sortOrder}
        onChange={(e) => setF({ ...f, sortOrder: Number(e.target.value) })}
      />
      <label className="flex items-center gap-1 text-sm whitespace-nowrap">
        <input
          type="checkbox"
          checked={f.isActive}
          onChange={(e) => setF({ ...f, isActive: e.target.checked })}
        />
        {t('adminShop.shown')}
      </label>
      <Button size="sm" variant="outline" disabled={busy}>
        {c ? t('admin.save') : t('admin.add')}
      </Button>
      {error && (
        <div className="col-span-full">
          <Notice kind="error">{error}</Notice>
        </div>
      )}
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
              <CategoryRow key={c.id} c={c} onSaved={cats.setData} />
            ))}
            <CategoryRow c={null} onSaved={cats.setData} />
          </div>
        </Card>
      )}
    </div>
  );
}
