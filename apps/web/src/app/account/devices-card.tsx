'use client';

import { deviceName, formatDateTimeIST, type SessionInfo } from '@nextzen/shared';
import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';

export function DevicesCard() {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const [list, setList] = useState<SessionInfo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api.auth
        .sessions()
        .then(setList)
        .catch((e: unknown) => setError(apiMessage(e, t('errors.generic')))),
    [api, t],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const act = async (fn: () => Promise<unknown>, done?: (r: unknown) => void) => {
    setError(null);
    setOk(null);
    try {
      done?.(await fn());
      await load();
    } catch (e) {
      setError(apiMessage(e, t('errors.generic')));
    }
  };

  const others = list?.filter((s) => !s.current) ?? [];
  const when = (d: string) => formatDateTimeIST(d, locale);
  return (
    <Card className="flex flex-col gap-3 p-6 sm:p-8">
      <h2 className="text-lg font-bold">{t('security.devices')}</h2>
      {!list ? (
        <p className="text-text-muted">{t('common.loading')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {[...list]
            .sort((a, b) => Number(b.current) - Number(a.current))
            .map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold">
                    {deviceName(s.userAgent)}
                    {s.current && (
                      <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                        {t('security.thisDevice')}
                      </span>
                    )}
                  </p>
                  <p className="text-sm text-text-muted">
                    {t('security.signedIn', { date: when(s.signedInAt) })} ·{' '}
                    {t('security.lastActive', { date: when(s.lastActiveAt) })}
                    {s.ip ? ` · ${s.ip}` : ''}
                  </p>
                </div>
                {!s.current && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void act(() => api.auth.endSession(s.id))}
                  >
                    {t('security.logOutDevice')}
                  </Button>
                )}
              </li>
            ))}
        </ul>
      )}
      {list && !others.length && (
        <p className="text-sm text-text-muted">{t('security.noOthers')}</p>
      )}
      {others.length > 1 && (
        <Button
          variant="outline"
          className="self-start"
          onClick={() =>
            void act(
              () => api.auth.endAllSessions(true),
              (r) =>
                setOk(t('security.loggedOutOthers', { count: (r as { ended: number }).ended })),
            )
          }
        >
          {t('security.logOutOthers')}
        </Button>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {ok && <Notice kind="ok">{ok}</Notice>}
    </Card>
  );
}
