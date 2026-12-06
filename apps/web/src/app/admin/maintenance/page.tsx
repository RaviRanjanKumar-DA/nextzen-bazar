'use client';

import type { MaintenanceSettings } from '@nextzen/shared';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';

const area = 'min-h-24 w-full rounded-md border border-border bg-surface p-3';

export default function MaintenancePage() {
  const { t } = useI18n();
  const { api } = useSession();
  const [m, setM] = useState<MaintenanceSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    api
      .get<MaintenanceSettings>('/admin/settings/maintenance')
      .then(setM)
      .catch((e: unknown) => setError(apiMessage(e, t('errors.generic'))));
  }, [api, t]);

  const save = async (enabled: boolean) => {
    if (!m) return;
    setBusy(true);
    setError(null);
    setOk(false);
    try {
      setM(await api.put<MaintenanceSettings>('/admin/settings/maintenance', { ...m, enabled }));
      setOk(true);
    } catch (e) {
      setError(apiMessage(e, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  };

  if (!m) return error ? <Notice kind="error">{error}</Notice> : <p>{t('common.loading')}</p>;
  const msg = (lang: 'hi' | 'en', v: string) =>
    setM({ ...m, message: { ...m.message, [lang]: v } });
  return (
    <Card className="flex max-w-2xl flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t('admin.maintenanceSwitch')}</h2>
        <span
          className={
            m.enabled
              ? 'rounded-full bg-warning/20 px-3 py-1 text-sm font-semibold'
              : 'rounded-full bg-surface-alt px-3 py-1 text-sm text-text-muted'
          }
        >
          {m.enabled ? t('admin.on') : t('admin.off')}
        </span>
      </div>
      <p className="text-sm text-text-muted">{t('admin.maintenanceHint')}</p>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">{t('admin.messageHi')}</span>
        <textarea
          lang="hi"
          className={area}
          maxLength={300}
          value={m.message.hi}
          onChange={(e) => msg('hi', e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">{t('admin.messageEn')}</span>
        <textarea
          lang="en"
          className={area}
          maxLength={300}
          value={m.message.en}
          onChange={(e) => msg('en', e.target.value)}
        />
      </label>
      {error && <Notice kind="error">{error}</Notice>}
      {ok && <Notice kind="ok">{t('admin.saved')}</Notice>}
      <div className="flex flex-wrap gap-2">
        {m.enabled ? (
          <>
            <Button disabled={busy} onClick={() => void save(false)}>
              {t('admin.turnOff')}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => void save(true)}>
              {t('admin.save')}
            </Button>
          </>
        ) : (
          <>
            <Button variant="accent" disabled={busy} onClick={() => void save(true)}>
              {t('admin.turnOn')}
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => void save(false)}>
              {t('admin.save')}
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}
