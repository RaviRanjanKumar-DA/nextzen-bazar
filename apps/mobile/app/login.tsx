import {
  ApiError,
  isTwoFactorChallenge,
  normalizeIndianMobile,
  type LoginBy,
} from '@nextzen/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useI18n } from '@/i18n';
import { formatPhone } from '@/lib/format';
import { useSession } from '@/session';
import { useTheme } from '@/theme';
import { Button, Card, Field, Screen, Txt } from '@/ui';

// Mock providers in development: show the test code and the test Google button.
const MOCK = process.env.EXPO_PUBLIC_AUTH_MOCK !== 'false';

export default function Login() {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { api, loginWithOtp, loginWithGoogle, verifyTwoFactor } = useSession();
  const [step, setStep] = useState<'phone' | 'code' | 'twofa'>('phone');
  const [challenge, setChallenge] = useState('');
  const [tfCode, setTfCode] = useState('');
  const [phone, setPhone] = useState('');
  const [e164, setE164] = useState('');
  const [via, setVia] = useState<LoginBy>('sms');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (step !== 'code') return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [step]);
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));

  const message = (e: unknown, fallback: string) => {
    if (e instanceof ApiError) {
      if (e.isNetwork) return t('errors.network');
      if (e.status === 429) return t('errors.tooMany');
      if (e.status >= 500) return t('errors.generic');
    }
    return fallback;
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const sendCode = () => {
    const n = normalizeIndianMobile(phone);
    if (!n) return setError(t('errors.invalidPhone'));
    void run(async () => {
      try {
        const r = await api.auth.requestOtp(n, locale);
        setVia(r.via);
        setE164(n);
        setCode('');
        setStep('code');
        setNow(Date.now());
        setResendAt(Date.now() + r.resendInSec * 1000);
      } catch (e) {
        setError(message(e, t('errors.invalidPhone')));
      }
    });
  };

  const verify = () => {
    if (!/^\d{6}$/.test(code)) return setError(t('auth.invalidCode'));
    void run(async () => {
      try {
        const r = await loginWithOtp(e164, code);
        if (isTwoFactorChallenge(r)) return askSecondStep(r.challengeToken);
        done();
      } catch (e) {
        setError(message(e, t('auth.invalidCode')));
      }
    });
  };

  function askSecondStep(token: string) {
    setChallenge(token);
    setTfCode('');
    setStep('twofa');
  }

  const verifySecond = () => {
    const v = tfCode.trim().toUpperCase();
    if (!/^(\d{6}|[A-Z0-9]{4}-?[A-Z0-9]{4})$/.test(v)) return setError(t('auth.invalidCode'));
    void run(async () => {
      try {
        await verifyTwoFactor(challenge, v);
        done();
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          setError(e.message);
          if (!/tries left/.test(e.message)) setStep('phone');
        } else setError(message(e, t('errors.generic')));
      }
    });
  };

  const google = () =>
    void run(async () => {
      try {
        // Real Google sign-in (expo-auth-session) comes with GOOGLE_CLIENT_ID.
        const r = await loginWithGoogle('mock:test.user@example.com:Test User');
        if (isTwoFactorChallenge(r)) return askSecondStep(r.challengeToken);
        done();
      } catch (e) {
        setError(message(e, t('errors.generic')));
      }
    });

  return (
    <Screen>
      <Card style={{ gap: 16 }}>
        <Txt size="xl" weight="700">
          {t('auth.loginTitle')}
        </Txt>

        {step === 'twofa' ? (
          <>
            <Txt weight="700">{t('auth.twoFactorTitle')}</Txt>
            <Txt muted>{t('auth.twoFactorHint')}</Txt>
            <Field
              label={t('auth.twoFactorCode')}
              autoCapitalize="characters"
              textContentType="oneTimeCode"
              maxLength={9}
              value={tfCode}
              onChangeText={setTfCode}
              onSubmitEditing={verifySecond}
              invalid={Boolean(error)}
              style={{ textAlign: 'center', letterSpacing: 6, fontSize: 22 }}
              autoFocus
            />
            <Button title={t('auth.verify')} onPress={verifySecond} busy={busy} />
          </>
        ) : step === 'phone' ? (
          <>
            <Field
              label={t('auth.phoneLabel')}
              placeholder={t('auth.phonePlaceholder')}
              keyboardType="number-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              maxLength={14}
              value={phone}
              onChangeText={setPhone}
              onSubmitEditing={sendCode}
              invalid={Boolean(error)}
              autoFocus
            />
            <Button title={t('auth.sendCode')} onPress={sendCode} busy={busy} />
          </>
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              <Txt muted>
                {t(via === 'whatsapp' ? 'whatsapp.sentTo' : 'auth.codeSentTo', {
                  phone: formatPhone(e164),
                })}
              </Txt>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setStep('phone');
                  setError(null);
                }}
              >
                <Text style={{ color: c.primary, fontWeight: '600' }}>
                  {t('auth.changeNumber')}
                </Text>
              </Pressable>
            </View>
            <Field
              label={t('auth.codeLabel')}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="sms-otp"
              maxLength={6}
              value={code}
              onChangeText={(v) => setCode(v.replace(/\D/g, ''))}
              onSubmitEditing={verify}
              invalid={Boolean(error)}
              style={{ textAlign: 'center', letterSpacing: 8, fontSize: 24 }}
              autoFocus
            />
            {MOCK && (
              <Txt size="sm" muted>
                {t('auth.testModeHint', { code: '123456' })}
              </Txt>
            )}
            <Button title={t('auth.verify')} onPress={verify} busy={busy} />
            <Button
              title={wait > 0 ? t('auth.resendIn', { seconds: wait }) : t('auth.resend')}
              variant="link"
              disabled={wait > 0 || busy}
              onPress={sendCode}
            />
          </>
        )}

        {error && (
          <Text accessibilityRole="alert" style={{ color: c.danger, fontWeight: '600' }}>
            {error}
          </Text>
        )}

        {MOCK && step === 'phone' && (
          <>
            <Txt muted size="sm">
              {t('auth.or')}
            </Txt>
            <Button
              title={t('auth.continueWithGoogle')}
              variant="outline"
              onPress={google}
              disabled={busy}
            />
          </>
        )}
        <Txt size="xs" muted>
          {t('auth.terms')}
        </Txt>
      </Card>
    </Screen>
  );
}
