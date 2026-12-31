'use client';

import type { CategoryInput } from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { useAction } from '@/lib/use-load';
import { cn } from '@/lib/utils';

/** One line of the category editor; the shop and home services screens both use it. */
export function CategoryRow<T>({
  base,
  c,
  withReturns,
  onSaved,
}: {
  base: string; // API path of the list
  c: (Required<CategoryInput> & { id: string; returnable?: boolean }) | null;
  withReturns?: boolean; // shop categories only
  onSaved: (all: T) => void;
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
    ...(withReturns ? { returnable: c?.returnable ?? true } : {}),
  };
  const [f, setF] = useState(first);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      onSaved(c ? await api.put<T>(`${base}/${c.id}`, f) : await api.post<T>(base, f));
      if (!c) setF(first);
    });
  };
  const input = 'min-h-9';
  return (
    <form
      onSubmit={submit}
      className={cn(
        'grid grid-cols-[3.5rem_1fr_1fr] items-center gap-2 py-2',
        withReturns
          ? 'lg:grid-cols-[3.5rem_1fr_1fr_5rem_auto_auto_auto]'
          : 'sm:grid-cols-[3.5rem_1fr_1fr_5rem_auto_auto]',
      )}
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
      {withReturns && (
        <label className="flex items-center gap-1 text-sm whitespace-nowrap">
          <input
            type="checkbox"
            checked={f.returnable}
            onChange={(e) => setF({ ...f, returnable: e.target.checked })}
          />
          {t('adminOffers.returnable')}
        </label>
      )}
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
