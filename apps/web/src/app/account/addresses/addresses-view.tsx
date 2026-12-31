'use client';

import type { AddressView } from '@nextzen/shared';
import { useState } from 'react';
import { AddressForm, AddressText } from '@/components/address-form';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { useAction, useLoad, useLoggedIn } from '@/lib/use-load';

export function AddressesView() {
  const { t } = useI18n();
  const { api } = useSession();
  useLoggedIn();
  const list = useLoad('addresses', (a) => a.get<AddressView[]>('/addresses'));
  const { busy, error, run } = useAction();
  const [open, setOpen] = useState<string | null>(null); // address id, or "new"
  const done = () => {
    setOpen(null);
    void list.reload();
  };
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('address.title')}</h1>
      {(error || list.error) && <Notice kind="error">{error || list.error}</Notice>}
      {!list.data && !list.error && <p className="text-text-muted">{t('common.loading')}</p>}
      {list.data?.map((a) => (
        <Card key={a.id} className="flex flex-col gap-3">
          {open === a.id ? (
            <AddressForm address={a} onSaved={done} onCancel={() => setOpen(null)} />
          ) : (
            <>
              <AddressText a={a} />
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setOpen(a.id)}>
                  {t('address.edit')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void run(() => api.delete(`/addresses/${a.id}`)).then(done)}
                >
                  {t('admin.delete')}
                </Button>
              </div>
            </>
          )}
        </Card>
      ))}
      {open === 'new' ? (
        <Card>
          <AddressForm onSaved={done} onCancel={() => setOpen(null)} />
        </Card>
      ) : (
        <Button variant="outline" onClick={() => setOpen('new')}>
          {t('address.add')}
        </Button>
      )}
    </div>
  );
}
