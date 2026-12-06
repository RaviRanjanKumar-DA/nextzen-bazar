'use client';

import { SOCIAL_LINKS, type ContactSettings } from '@nextzen/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';

type Form = Record<string, string> & { others?: never };
const BASIC = ['phone', 'whatsapp', 'email', 'address', 'hours'] as const;

export default function ContactPage() {
  const { t } = useI18n();
  const { api } = useSession();
  const [form, setForm] = useState<Form>({});
  const [others, setOthers] = useState<{ label: string; url: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get<ContactSettings>('/admin/settings/contact')
      .then(({ others: o, ...rest }) => {
        const f: Record<string, string> = {};
        for (const [k, v] of Object.entries(rest))
          if (typeof v === 'string') f[k] = v.replace(/^\+91/, '');
        setForm(f as Form);
        setOthers(o ?? []);
      })
      .catch((e: unknown) => setError(apiMessage(e, t('errors.generic'))));
  }, [api, t]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(false);
    try {
      await api.put('/admin/settings/contact', {
        ...form,
        others: others.filter((o) => o.label || o.url),
      });
      setOk(true);
    } catch (err) {
      setError(apiMessage(err, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  };
  const field = (key: string, label: string, type = 'text') => (
    <label key={key} className="flex flex-col gap-1">
      <span className="text-sm font-semibold">{label}</span>
      <Input
        type={type}
        value={form[key] ?? ''}
        onChange={(e) => setForm({ ...form, [key]: e.target.value } as Form)}
        placeholder={type === 'url' ? 'https://' : undefined}
      />
    </label>
  );

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Card className="grid gap-4 sm:grid-cols-2">
        {BASIC.map((k) =>
          field(
            k,
            t(`admin.${k}`),
            k === 'email' ? 'email' : k === 'phone' || k === 'whatsapp' ? 'tel' : 'text',
          ),
        )}
      </Card>
      <Card className="flex flex-col gap-4">
        <h2 className="font-bold">{t('admin.socialLinks')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {SOCIAL_LINKS.map((s) => field(s.key, s.label, 'url'))}
        </div>
      </Card>
      <Card className="flex flex-col gap-3">
        <h2 className="font-bold">{t('admin.otherLinks')}</h2>
        {others.map((o, i) => (
          <div key={i} className="flex flex-col gap-2 sm:flex-row">
            <Input
              aria-label={t('admin.label')}
              placeholder={t('admin.label')}
              value={o.label}
              className="sm:max-w-48"
              onChange={(e) =>
                setOthers(others.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))
              }
            />
            <Input
              aria-label={t('admin.link')}
              placeholder={t('admin.link')}
              type="url"
              value={o.url}
              onChange={(e) =>
                setOthers(others.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))
              }
            />
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOthers(others.filter((_, j) => j !== i))}
            >
              {t('admin.remove')}
            </Button>
          </div>
        ))}
        {others.length < 10 && (
          <Button
            type="button"
            variant="outline"
            className="self-start"
            onClick={() => setOthers([...others, { label: '', url: '' }])}
          >
            + {t('admin.addLink')}
          </Button>
        )}
      </Card>
      {error && <Notice kind="error">{error}</Notice>}
      {ok && <Notice kind="ok">{t('admin.saved')}</Notice>}
      <Button type="submit" className="self-start" disabled={busy}>
        {t('admin.save')}
      </Button>
    </form>
  );
}
