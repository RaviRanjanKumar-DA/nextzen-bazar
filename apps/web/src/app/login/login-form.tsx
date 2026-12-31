'use client';

import { ApiError, normalizeIndianMobile, type LoginBy } from '@nextzen/shared';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { formatPhone } from '@/lib/auth-utils';

const MOCK = process.env.NEXT_PUBLIC_AUTH_MOCK === 'true';

export function LoginForm({ next, loginBy = 'sms' }: { next: string; loginBy?: LoginBy }) {
  const { t, locale } = useI18n();
  const { api, status, loginWithOtp, loginWithGoogle, loginWithPassword, verifyTwoFactor } =
    useSession();
  const router = useRouter();
  const [step, setStep] = useState<'phone' | 'code' | 'twofa' | 'password'>(
    loginBy === 'none' ? 'password' : 'phone',
  );
  const [password, setPassword] = useState('');
  const [challenge, setChallenge] = useState('');
  const [tfCode, setTfCode] = useState('');
  const [phone, setPhone] = useState('');
  const [e164, setE164] = useState('');
  const [via, setVia] = useState<LoginBy>(loginBy);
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
        const r = await api.auth.requestOtp(n, locale);
        setVia(r.via);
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
        const r = await loginWithOtp(e164, code);
        if ('twoFactorRequired' in r) return askSecondStep(r.challengeToken);
        router.replace(next);
      } catch (err) {
        setError(message(err, t('auth.invalidCode')));
      }
    });
  };

  const passwordLogin = (e: FormEvent) => {
    e.preventDefault();
    const n = normalizeIndianMobile(phone);
    if (!n) return setError(t('errors.invalidPhone'));
    if (!password) return setError(t('auth.wrongPassword'));
    return run(async () => {
      try {
        const r = await loginWithPassword(n, password);
        setPassword('');
        if ('twoFactorRequired' in r) return askSecondStep(r.challengeToken);
        router.replace(next);
      } catch (err) {
        setError(
          err instanceof ApiError && err.status === 429
            ? err.message
            : message(err, t('auth.wrongPassword')),
        );
      }
    });
  };

  function askSecondStep(token: string) {
    setChallenge(token);
    setTfCode('');
    setStep('twofa');
  }

  const verifySecond = (e: FormEvent) => {
    e.preventDefault();
    const c = tfCode.trim().toUpperCase();
    if (!/^(\d{6}|[A-Z0-9]{4}-?[A-Z0-9]{4})$/.test(c)) return setError(t('auth.invalidCode'));
    return run(async () => {
      try {
        await verifyTwoFactor(challenge, c);
        router.replace(next);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setError(err.message);
          // Expired or too many tries → start again.
          if (!/tries left/.test(err.message)) setStep('phone');
        } else setError(message(err, t('errors.generic')));
      }
    });
  };

  const google = () =>
    run(async () => {
      try {
        // Real Google sign-in (Google Identity Services) is wired when GOOGLE_CLIENT_ID is set.
        const r = await loginWithGoogle('mock:test.user@example.com:Test User');
        if ('twoFactorRequired' in r) return askSecondStep(r.challengeToken);
        router.replace(next);
      } catch (err) {
        setError(message(err, t('errors.generic')));
      }
    });

  return (
    <Card className="mx-auto w-full max-w-md p-6 sm:p-8">
      <h1 className="text-2xl font-bold">{t('auth.loginTitle')}</h1>

      {step === 'password' ? (
        <form onSubmit={passwordLogin} className="mt-6 flex flex-col gap-4" noValidate>
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold">{t('auth.phoneLabel')}</span>
            <Input
              type="tel"
              inputMode="numeric"
              autoComplete="username"
              maxLength={14}
              placeholder={t('auth.phonePlaceholder')}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              autoFocus
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold">{t('auth.password')}</span>
            <Input
              type="password"
              autoComplete="current-password"
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(error)}
            />
          </label>
          <Button type="submit" block disabled={busy}>
            {busy ? t('common.loading') : t('auth.login')}
          </Button>
          {loginBy === 'none' ? (
            <p className="text-sm text-text-muted">{t('whatsapp.noCodes')}</p>
          ) : (
            <Button
              type="button"
              variant="link"
              className="self-center"
              onClick={() => {
                setStep('phone');
                setError(null);
              }}
            >
              {t('auth.useOtp')}
            </Button>
          )}
        </form>
      ) : step === 'twofa' ? (
        <form onSubmit={verifySecond} className="mt-6 flex flex-col gap-4" noValidate>
          <h2 className="text-lg font-bold">{t('auth.twoFactorTitle')}</h2>
          <p className="text-text-muted">{t('auth.twoFactorHint')}</p>
          <label className="flex flex-col gap-1.5">
            <span className="font-semibold">{t('auth.twoFactorCode')}</span>
            <Input
              autoComplete="one-time-code"
              maxLength={9}
              className="text-center text-2xl tracking-[0.3em]"
              value={tfCode}
              onChange={(e) => setTfCode(e.target.value)}
              aria-invalid={Boolean(error)}
              autoFocus
            />
          </label>
          <Button type="submit" block disabled={busy}>
            {busy ? t('common.loading') : t('auth.verify')}
          </Button>
        </form>
      ) : step === 'phone' ? (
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
            {busy
              ? t('common.loading')
              : t(loginBy === 'whatsapp' ? 'whatsapp.sendCode' : 'auth.sendCode')}
          </Button>
          {loginBy === 'whatsapp' && (
            <p className="text-sm text-text-muted">{t('whatsapp.loginNote')}</p>
          )}
          <Button
            type="button"
            variant="link"
            className="self-center"
            onClick={() => {
              setStep('password');
              setError(null);
            }}
          >
            {t('auth.usePassword')}
          </Button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-6 flex flex-col gap-4" noValidate>
          <p className="text-text-muted">
            {t(via === 'whatsapp' ? 'whatsapp.sentTo' : 'auth.codeSentTo', {
              phone: formatPhone(e164),
            })}{' '}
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
