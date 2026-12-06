'use client';

import type { Me } from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';

/** Staff only: set or change the password used for mobile + password login. */
export function PasswordCard({ me, onChange }: { me: Me; onChange: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.auth.changePassword({
        currentPassword: me.hasPassword ? current : undefined,
        newPassword: next,
      });
      setOk(true);
      setOpen(false);
      setCurrent('');
      setNext('');
      onChange();
    } catch (err) {
      setError(apiMessage(err, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="flex flex-col gap-3 p-6 sm:p-8">
      <h2 className="text-lg font-bold">{t('security.password')}</h2>
      <p className="text-text-muted">
        {me.hasPassword ? t('security.passwordSet') : t('security.passwordNone')}
      </p>
      {open ? (
        <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
          {me.hasPassword && (
            <label className="flex flex-col gap-1">
              <span className="text-sm font-semibold">{t('security.currentPassword')}</span>
              <Input
                type="password"
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
              />
            </label>
          )}
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">{t('security.newPassword')}</span>
            <Input
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              value={next}
              onChange={(e) => setNext(e.target.value)}
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || next.length < 8}>
              {t('admin.save')}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              {t('security.cancel')}
            </Button>
          </div>
        </form>
      ) : (
        <Button
          variant="outline"
          className="self-start"
          onClick={() => {
            setOk(false);
            setOpen(true);
          }}
        >
          {me.hasPassword ? t('security.changePassword') : t('security.setPassword')}
        </Button>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {ok && <Notice kind="ok">{t('security.passwordChanged')}</Notice>}
    </Card>
  );
}
