'use client';

import { useEffect, useState } from 'react';
import { pushState, turnOffPush, turnOnPush, type PushState } from '@/lib/push';
import { useAction } from '@/lib/use-load';
import { useI18n } from '../i18n-provider';
import { useSession } from '../session-provider';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Notice } from '../ui/notice';

/** Turns alerts on or off for this browser. `onlyWhenOff`: just a reminder, gone once it is on. */
export function AlertSwitch({ onlyWhenOff }: { onlyWhenOff?: boolean }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => {
    void pushState().then(setState);
  }, []);
  const go = (fn: () => Promise<void>) =>
    void run(fn).then(async () => setState(await pushState()));

  if (!state || state === 'none' || (onlyWhenOff && state === 'on')) return null;
  if (state === 'on')
    return (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-success">✓ {t('alerts.isOn')}</p>
        <Button
          size="sm"
          variant="ghost"
          disabled={busy}
          onClick={() => go(() => turnOffPush(api))}
        >
          {t('alerts.turnOff')}
        </Button>
      </div>
    );
  return (
    <Card className="flex flex-col items-start gap-2 bg-surface-alt">
      <h2 className="font-bold">🔔 {t('alerts.onTitle')}</h2>
      <p className="text-text-muted">{t(state === 'off' ? 'alerts.onText' : `alerts.${state}`)}</p>
      {error && <Notice kind="error">{error}</Notice>}
      {state === 'off' && (
        <Button size="sm" disabled={busy} onClick={() => go(() => turnOnPush(api, locale))}>
          {busy ? t('common.loading') : t('alerts.turnOn')}
        </Button>
      )}
    </Card>
  );
}
