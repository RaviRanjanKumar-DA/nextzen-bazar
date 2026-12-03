'use client';

import { ApiError, normalizeIndianMobile } from '@nextzen/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatPhone } from '@/lib/auth-utils';

const MOCK = process.env.NEXT_PUBLIC_AUTH_MOCK === 'true';

export function LoginForm({ next }: { next: string }) {
  const { t } = useI18n();
  const { api, status, loginWithOtp, loginWithGoogle } = useSession();
  const router = useRouter();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [phone, setPhone] = useState('');
  const [e164, setE164] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (status === 'in') router.replace(next);
  }, [status, next, router]);

  useEffect(() => {
    if (step !== 'code') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [step]);
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));

  function message(e: unknown, fallback: string): string {
    if (e instanceof ApiError) {
      if (e.isNetwork) return t('errors.network');
      if (e.status === 429) return t('errors.tooMany');
      if (e.status >= 500) return t('errors.generic');
    }
    return fallback;
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  }

  const sendCode = (e?: FormEvent) => {
    e?.preventDefault();
    const n = normalizeIndianMobile(phone);
    if (!n) return setError(t('errors.invalidPhone'));
    return run(async () => {
      try {
        const r = await api.auth.requestOtp(n);
        setE164(n);
        setCode('');
        setStep('code');
        setNow(Date.now());
        setResendAt(Date.now() + r.resendInSec * 1000);
      } catch (err) {
        setError(message(err, t('errors.invalidPhone')));
      }
    });
  };

  const verify = (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError(t('auth.invalidCode'));
    return run(async () => {
      try {
        await loginWithOtp(e164, code);
        router.replace(next);
      } catch (err) {
        setError(message(err, t('auth.invalidCode')));
      }
    });
  };

  const google = () =>
    run(async () => {
      try {
        // Real Google sign-in (Google Identity Services) is wired when GOOGLE_CLIENT_ID is set.
        await loginWithGoogle('mock:test.user@example.com:Test User');
        router.replace(next);
      } catch (err) {
        setError(message(err, t('errors.generic')));
      }
    });

  return (
    <Card className="mx-auto w-full max-w-md p-6 sm:p-8">
      <h1 className="text-2xl font-bold">{t('auth.loginTitle')}</h1>

      {step === 'phone' ? (
        <form onSubmit={sendCode} className="mt-6 flex flex-col gap-4" noValidate>
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold">{t('auth.phoneLabel')}</span>
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-border bg-surface-alt px-3 py-2.5 text-text-muted">
                +91
              </span>
              <Input
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                maxLength={14}
                placeholder={t('auth.phonePlaceholder')}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                aria-invalid={Boolean(error)}
                autoFocus
              />
            </div>
          </label>
          <Button type="submit" block disabled={busy}>
            {busy ? t('common.loading') : t('auth.sendCode')}
          </Button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-6 flex flex-col gap-4" noValidate>
          <p className="text-text-muted">
            {t('auth.codeSentTo', { phone: formatPhone(e164) })}{' '}
            <button
              type="button"
              className="font-semibold text-primary hover:underline"
              onClick={() => {
                setStep('phone');
                setError(null);
              }}
            >
              {t('auth.changeNumber')}
            </button>
          </p>
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold">{t('auth.codeLabel')}</span>
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              className="text-center text-2xl tracking-[0.5em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              aria-invalid={Boolean(error)}
              autoFocus
            />
          </label>
          {MOCK && (
            <p className="rounded-md bg-surface-alt px-3 py-2 text-sm text-text-muted">
              {t('auth.testModeHint', { code: '123456' })}
            </p>
          )}
          <Button type="submit" block disabled={busy}>
            {busy ? t('common.loading') : t('auth.verify')}
          </Button>
          <Button
            type="button"
            variant="link"
            disabled={wait > 0 || busy}
            onClick={() => void sendCode()}
            className="self-center"
          >
            {wait > 0 ? t('auth.resendIn', { seconds: wait }) : t('auth.resend')}
          </Button>
        </form>
      )}

      {error && (
        <p role="alert" className="mt-4 text-sm font-semibold text-danger">
          {error}
        </p>
      )}

      {MOCK && step === 'phone' && (
        <>
          <div className="my-5 flex items-center gap-3 text-sm text-text-muted">
            <span className="h-px flex-1 bg-border" />
            {t('auth.or')}
            <span className="h-px flex-1 bg-border" />
          </div>
          <Button variant="outline" block onClick={() => void google()} disabled={busy}>
            <span aria-hidden className="font-bold text-info">
              G
            </span>
            {t('auth.continueWithGoogle')}
          </Button>
        </>
      )}

      <p className="mt-6 text-xs text-text-muted">{t('auth.terms')}</p>
    </Card>
  );
}
