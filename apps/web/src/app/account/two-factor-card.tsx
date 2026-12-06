'use client';

import { isStaff, type Me, type TwoFactorSetup } from '@nextzen/shared';
import QRCode from 'qrcode';
import { useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';

type Mode = 'idle' | 'setup' | 'codes' | 'disable';

export function TwoFactorCard({ me, onChange }: { me: Me; onChange: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const [mode, setMode] = useState<Mode>('idle');
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null);
  const [qr, setQr] = useState('');
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(apiMessage(e, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  }

  const start = () =>
    run(async () => {
      const s = await api.auth.twoFactorSetup();
      setSetup(s);
      setQr(await QRCode.toDataURL(s.otpauthUrl, { margin: 1, width: 200 }));
      setCode('');
      setMode('setup');
    });

  const enable = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const r = await api.auth.twoFactorEnable(code.trim());
      setCodes(r.recoveryCodes);
      setMode('codes');
    });
  };

  const disable = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      await api.auth.twoFactorDisable(code.trim());
      setMode('idle');
      setCode('');
      onChange();
    });
  };

  const on = me.twoFactorEnabled;
  return (
    <Card className="flex flex-col gap-3 p-6 sm:p-8">
      <h2 className="text-lg font-bold">
        {t('security.twoFactor')}{' '}
        <span
          className={
            on
              ? 'ml-1 rounded-full bg-success/15 px-2 py-0.5 text-sm text-success'
              : 'ml-1 rounded-full bg-surface-alt px-2 py-0.5 text-sm text-text-muted'
          }
        >
          {on ? t('admin.on') : t('admin.off')}
        </span>
      </h2>

      {mode === 'idle' && (
        <>
          <p className="text-text-muted">
            {on ? t('security.twoFactorOnText') : t('security.twoFactorOff')}
          </p>
          {!on && isStaff(me.roles) && (
            <p className="text-sm font-semibold text-warning">{t('security.recommended')}</p>
          )}
          <Button
            className="self-start"
            variant={on ? 'outline' : 'primary'}
            disabled={busy}
            onClick={() => (on ? (setCode(''), setMode('disable')) : void start())}
          >
            {on ? t('security.turnOff') : t('security.setUp')}
          </Button>
        </>
      )}

      {mode === 'setup' && setup && (
        <form onSubmit={enable} className="flex flex-col gap-3" noValidate>
          <p className="font-semibold">{t('security.scan')}</p>
          {qr && (
            <img src={qr} alt="QR" width={200} height={200} className="rounded-md bg-white p-1" />
          )}
          <p className="text-sm break-all text-text-muted">
            {t('security.orType', { secret: setup.secret.replace(/(.{4})/g, '$1 ').trim() })}
          </p>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">{t('security.enterCode')}</span>
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="max-w-48 text-center text-xl tracking-[0.4em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || code.length !== 6}>
              {t('security.confirm')}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setMode('idle')}>
              {t('security.cancel')}
            </Button>
          </div>
        </form>
      )}

      {mode === 'codes' && (
        <div className="flex flex-col gap-3">
          <p className="font-semibold">{t('security.recoveryTitle')}</p>
          <p className="text-sm text-text-muted">{t('security.recoveryHint')}</p>
          <ul className="grid grid-cols-2 gap-2 rounded-md bg-surface-alt p-3 font-mono">
            {codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                void navigator.clipboard.writeText(codes.join('\n')).then(() => setCopied(true))
              }
            >
              {copied ? t('security.copied') : t('security.copy')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setCodes([]);
                setMode('idle');
                onChange();
              }}
            >
              {t('security.done')}
            </Button>
          </div>
        </div>
      )}

      {mode === 'disable' && (
        <form onSubmit={disable} className="flex flex-col gap-3" noValidate>
          <p className="text-text-muted">{t('security.turnOffHint')}</p>
          <Input
            autoComplete="one-time-code"
            maxLength={9}
            className="max-w-48 text-center text-xl tracking-[0.3em]"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            aria-label={t('auth.twoFactorCode')}
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || code.trim().length < 6}>
              {t('security.turnOff')}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setMode('idle')}>
              {t('security.cancel')}
            </Button>
          </div>
        </form>
      )}

      {error && <Notice kind="error">{error}</Notice>}
    </Card>
  );
}
