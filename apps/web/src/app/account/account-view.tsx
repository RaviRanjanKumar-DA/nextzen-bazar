'use client';

import type { Me } from '@nextzen/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatPhone } from '@/lib/auth-utils';

export function AccountView() {
  const { t } = useI18n();
  const { status, api, logout } = useSession();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState(false);
  const leaving = useRef(false); // logging out → go home, not to the login page

  useEffect(() => {
    if (status === 'out' && !leaving.current) router.replace('/login?next=/account');
    if (status !== 'in') return;
    api.auth
      .me()
      .then(setMe)
      .catch(() => setError(true));
  }, [status, api, router]);

  const rows: [string, string | null | undefined][] = [
    [t('account.name'), me?.name],
    [t('account.phone'), me?.phone && formatPhone(me.phone)],
    [t('account.email'), me?.email],
    [t('account.roles'), me?.roles.join(', ')],
  ];

  return (
    <Card className="mx-auto w-full max-w-md p-6 sm:p-8">
      <h1 className="text-2xl font-bold">{t('account.title')}</h1>
      {error ? (
        <p role="alert" className="mt-4 text-danger">
          {t('errors.generic')}
        </p>
      ) : !me ? (
        <p className="mt-4 text-text-muted">{t('common.loading')}</p>
      ) : (
        <dl className="mt-6 divide-y divide-border">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 py-3">
              <dt className="text-text-muted">{k}</dt>
              <dd className="text-right font-semibold">{v || t('account.notSet')}</dd>
            </div>
          ))}
        </dl>
      )}
      <Button
        variant="outline"
        block
        className="mt-6"
        onClick={async () => {
          leaving.current = true;
          await logout();
          router.replace('/');
        }}
      >
        {t('auth.logout')}
      </Button>
    </Card>
  );
}
