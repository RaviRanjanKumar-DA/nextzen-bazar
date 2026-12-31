'use client';

import { isStaff, type Me } from '@nextzen/shared';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatPhone } from '@/lib/auth-utils';
import { DevicesCard } from './devices-card';
import { PasswordCard } from './password-card';
import { ProfileForm } from './profile-form';
import { WhatsappCard } from './whatsapp-card';
import { TwoFactorCard } from './two-factor-card';

export function AccountView() {
  const { t } = useI18n();
  const { status, api, logout } = useSession();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);
  const leaving = useRef(false); // logging out → go home, not to the login page

  const load = useCallback(
    () =>
      api.auth
        .me()
        .then(setMe)
        .catch(() => setError(true)),
    [api],
  );
  useEffect(() => {
    if (status === 'out' && !leaving.current) router.replace('/login?next=/account');
    if (status === 'in') void load();
  }, [status, load, router]);

  const rows: [string, string | null | undefined][] = [
    [t('account.name'), me?.name],
    [t('account.phone'), me?.phone && formatPhone(me.phone)],
    [t('account.email'), me?.email],
    [t('account.language'), me && t(`language.${me.locale}`)],
    [t('account.roles'), me?.roles.join(', ')],
  ];

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-6">
      <Card className="p-6 sm:p-8">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">{t('account.title')}</h1>
          {me && !editing && (
            <Button size="sm" variant="outline" onClick={() => setEditing(true)}>
              {t('account.edit')}
            </Button>
          )}
        </div>
        {error ? (
          <p role="alert" className="mt-4 text-danger">
            {t('errors.generic')}
          </p>
        ) : !me ? (
          <p className="mt-4 text-text-muted">{t('common.loading')}</p>
        ) : editing ? (
          <ProfileForm
            me={me}
            onDone={(updated) => {
              if (updated) setMe(updated);
              setEditing(false);
            }}
          />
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
      </Card>

      {me && (
        <nav className="grid grid-cols-2 gap-2" aria-label={t('account.title')}>
          {[
            { href: '/orders', label: t('nav.orders') },
            { href: '/bookings', label: t('bookings.title') },
            { href: '/account/addresses', label: t('address.title') },
            me.roles.includes('vendor')
              ? { href: '/vendor', label: t('vendor.myShop') }
              : { href: '/sell', label: t('sell.cta') },
            me.roles.includes('service_provider')
              ? { href: '/provider', label: t('provider.title') }
              : { href: '/work', label: t('work.cta') },
            ...(isStaff(me.roles) ? [{ href: '/admin', label: t('admin.admin') }] : []),
          ].map((l) => (
            <Link key={l.href} href={l.href} className={buttonVariants({ variant: 'outline' })}>
              {l.label}
            </Link>
          ))}
        </nav>
      )}

      {me && (
        <>
          {isStaff(me.roles) && <PasswordCard me={me} onChange={() => void load()} />}
          <TwoFactorCard me={me} onChange={() => void load()} />
          <WhatsappCard me={me} onChange={setMe} />
          <DevicesCard />
        </>
      )}

      <Button
        variant="outline"
        block
        onClick={async () => {
          leaving.current = true;
          await logout();
          router.replace('/');
        }}
      >
        {t('auth.logout')}
      </Button>
    </div>
  );
}
