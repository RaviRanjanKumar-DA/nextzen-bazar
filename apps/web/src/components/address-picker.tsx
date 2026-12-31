'use client';

import type { AddressView } from '@nextzen/shared';
import { useState } from 'react';
import { useLoad } from '@/lib/use-load';
import { cn } from '@/lib/utils';
import { AddressForm, AddressText } from './address-form';
import { useI18n } from './i18n-provider';
import { Button } from './ui/button';

/** The customer's saved addresses with one chosen (the default first). */
export function useAddresses() {
  const {
    data: list,
    error,
    reload,
  } = useLoad('addresses', (a) => a.get<AddressView[]>('/addresses'));
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  return {
    list,
    error,
    reload,
    address: list?.find((a) => a.id === picked) ?? list?.[0],
    pick: setPicked,
    adding: adding || (!!list && !list.length),
    setAdding,
  };
}

export function AddressPicker({
  list,
  address,
  pick,
  adding,
  setAdding,
  reload,
}: ReturnType<typeof useAddresses>) {
  const { t } = useI18n();
  if (adding)
    return (
      <AddressForm
        onSaved={(a) => {
          pick(a.id);
          setAdding(false);
          void reload();
        }}
        {...(list?.length ? { onCancel: () => setAdding(false) } : {})}
      />
    );
  return (
    <>
      {list?.map((a) => (
        <label
          key={a.id}
          className={cn(
            'flex cursor-pointer gap-3 rounded-md border p-3',
            a.id === address?.id ? 'border-primary bg-surface-alt' : 'border-border',
          )}
        >
          <input
            type="radio"
            name="address"
            checked={a.id === address?.id}
            onChange={() => pick(a.id)}
            className="mt-1 size-4 shrink-0"
          />
          <AddressText a={a} />
        </label>
      ))}
      <Button variant="outline" size="sm" className="self-start" onClick={() => setAdding(true)}>
        {t('address.add')}
      </Button>
    </>
  );
}
