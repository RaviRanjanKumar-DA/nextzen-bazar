'use client';

import { useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';

/** Asks for a short reason before something that cannot be taken back. */
export function ReasonForm({
  label,
  action,
  busy,
  onSubmit,
  onCancel,
}: {
  label: string;
  action: string;
  busy: boolean;
  onSubmit: (reason: string) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [reason, setReason] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(reason);
  };
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <Field label={label} className="min-w-60 flex-1">
        <Input
          autoFocus
          required
          minLength={3}
          maxLength={255}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Field>
      <Button disabled={busy}>{action}</Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        {t('common.back')}
      </Button>
    </form>
  );
}
