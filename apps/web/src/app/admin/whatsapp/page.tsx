'use client';

import type { TemplateState, WhatsappStatus } from '@nextzen/shared';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { useAction, useLoad } from '@/lib/use-load';

const MARK: Record<TemplateState, string> = {
  approved: '✅',
  pending: '⏳',
  rejected: '❌',
  missing: '▫️',
};

export default function WhatsappPage() {
  const { t } = useI18n();
  const { api } = useSession();
  const { data, setData, error } = useLoad('whatsapp', (a) =>
    a.get<WhatsappStatus>('/admin/whatsapp'),
  );
  const act = useAction();
  const [f, setF] = useState({
    phoneNumberId: '',
    businessAccountId: '',
    token: '',
    codes: true,
    alerts: true,
  });
  const [ok, setOk] = useState('');
  const first = !data?.tokenLast4;
  useEffect(() => {
    if (!data) return;
    const { phoneNumberId, businessAccountId, tokenLast4, codes, alerts } = data;
    setF({
      phoneNumberId,
      businessAccountId,
      token: '',
      codes: tokenLast4 ? codes : true,
      alerts: tokenLast4 ? alerts : true,
    });
  }, [data]);

  const go = (fn: () => Promise<WhatsappStatus>) => {
    setOk('');
    void act.run(async () => setData(await fn()));
  };
  const save = () =>
    go(() => {
      const { token, ...rest } = f;
      return api.put<WhatsappStatus>('/admin/whatsapp', { ...rest, ...(token ? { token } : {}) });
    });
  const test = () => {
    setOk('');
    void act.run(async () => {
      const r = await api.post<{ phone: string }>('/admin/whatsapp/test');
      setOk(t('whatsapp.testSent', { phone: formatPhone(r.phone) }));
    });
  };

  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return <p className="text-text-muted">{t('common.loading')}</p>;
  const count = (s: TemplateState) => data.templates.filter((x) => x.state === s).length;
  const names = [...new Set(data.templates.map((x) => x.name))];
  const field = (key: 'phoneNumberId' | 'businessAccountId' | 'token') => (
    <label className="flex flex-col gap-1">
      <span className="font-semibold">{t(`whatsapp.${key}`)}</span>
      <Input
        type={key === 'token' ? 'password' : 'text'}
        inputMode={key === 'token' ? undefined : 'numeric'}
        autoComplete="off"
        placeholder={
          key === 'token' && data.tokenLast4
            ? t('whatsapp.tokenSaved', { last4: data.tokenLast4 })
            : undefined
        }
        value={f[key]}
        onChange={(e) => setF({ ...f, [key]: e.target.value })}
      />
    </label>
  );
  const box = (key: 'codes' | 'alerts', label: string) => (
    <label className="flex items-center gap-2 font-semibold">
      <input
        type="checkbox"
        className="size-5 accent-primary"
        checked={f[key]}
        onChange={(e) => setF({ ...f, [key]: e.target.checked })}
      />
      {label}
    </label>
  );

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <p className="text-text-muted">{t('whatsapp.adminIntro')}</p>
      <Notice kind={data.codesReady ? 'ok' : 'error'}>
        {t(data.codesReady ? 'whatsapp.codesReady' : 'whatsapp.codesNotReady')}
      </Notice>
      {data.problem && (
        <Notice kind="error">{t('whatsapp.problem', { text: data.problem })}</Notice>
      )}
      {act.error && <Notice kind="error">{act.error}</Notice>}

      <Card className="flex flex-col gap-3">
        <h2 className="font-bold">{t('whatsapp.step1')}</h2>
        <p className="text-sm text-text-muted">{t('whatsapp.whereIds')}</p>
        {field('phoneNumberId')}
        {field('businessAccountId')}
        {field('token')}
        {box('codes', t('whatsapp.useCodes'))}
        {box('alerts', t('whatsapp.useAlerts'))}
        <Button size="sm" className="self-start" disabled={act.busy} onClick={save}>
          {t('admin.save')}
        </Button>
      </Card>

      {!first && (
        <>
          <Card className="flex flex-col gap-3">
            <h2 className="font-bold">{t('whatsapp.step2')}</h2>
            <p className="text-sm text-text-muted">{t('whatsapp.templatesText')}</p>
            <p className="font-semibold">
              {t('whatsapp.summary', {
                approved: count('approved'),
                pending: count('pending'),
                rejected: count('rejected'),
                missing: count('missing'),
              })}
            </p>
            <ul className="divide-y divide-border text-sm">
              {names.map((n) => (
                <li key={n} className="flex justify-between gap-3 py-1.5">
                  <span>
                    {n === 'login_code'
                      ? t('whatsapp.loginText')
                      : t(`alerts.${n}`, { ref: 'NZ…', amount: '₹…' })}
                  </span>
                  <span className="shrink-0">
                    {data.templates
                      .filter((x) => x.name === n)
                      .map((x) => `${x.locale === 'hi' ? 'हि' : 'En'} ${MARK[x.state]}`)
                      .join('  ')}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={act.busy || count('missing') + count('rejected') === 0}
                onClick={() => go(() => api.post<WhatsappStatus>('/admin/whatsapp/templates'))}
              >
                {act.busy ? t('common.loading') : t('whatsapp.makeTemplates')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={act.busy}
                onClick={() =>
                  go(() => api.get<WhatsappStatus>('/admin/whatsapp', { query: { fresh: 1 } }))
                }
              >
                {t('whatsapp.refresh')}
              </Button>
            </div>
          </Card>
          <Card className="flex flex-col items-start gap-3">
            <h2 className="font-bold">{t('whatsapp.step3')}</h2>
            <Button size="sm" variant="outline" disabled={act.busy} onClick={test}>
              {t('whatsapp.test')}
            </Button>
            {ok && <Notice kind="ok">{ok}</Notice>}
          </Card>
        </>
      )}
    </div>
  );
}
