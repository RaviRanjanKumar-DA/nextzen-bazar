'use client';

import type { Me } from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';

export function ProfileForm({ me, onDone }: { me: Me; onDone: (m?: Me) => void }) {
  const { t, locale, setLocale } = useI18n();
  const { api, reloadUser } = useSession();
  const [name, setName] = useState(me.name ?? '');
  const [email, setEmail] = useState(me.email ?? '');
  const [lang, setLang] = useState<'hi' | 'en'>(me.locale);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const updated = await api.auth.updateProfile({
        ...(name.trim() && name.trim() !== me.name ? { name } : {}),
        ...(email.trim() !== (me.email ?? '') ? { email: email.trim() } : {}),
        ...(lang !== me.locale ? { locale: lang } : {}),
      });
      await reloadUser();
      if (lang !== locale) setLocale(lang);
      onDone(updated);
    } catch (err) {
      if (err instanceof Error && /Nothing to update/.test(err.message)) return onDone();
      setError(apiMessage(err, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-6 flex flex-col gap-4" noValidate>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">{t('account.name')}</span>
        <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-semibold">{t('account.email')}</span>
        <Input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
        />
        <span className="text-xs text-text-muted">{t('account.emailNote')}</span>
      </label>
      <fieldset className="flex flex-col gap-1">
        <legend className="text-sm font-semibold">{t('account.language')}</legend>
        <div className="mt-1 flex gap-2">
          {(['hi', 'en'] as const).map((l) => (
            <Button
              key={l}
              type="button"
              size="sm"
              variant={lang === l ? 'primary' : 'outline'}
              aria-pressed={lang === l}
              onClick={() => setLang(l)}
            >
              {t(`language.${l}`)}
            </Button>
          ))}
        </div>
      </fieldset>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {t('account.saveProfile')}
        </Button>
        <Button type="button" variant="ghost" onClick={() => onDone()}>
          {t('security.cancel')}
        </Button>
      </div>
    </form>
  );
}
