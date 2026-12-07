'use client';

import type { MessageKey } from '@nextzen/i18n';
import type { LegalSettings } from '@nextzen/shared';
import { useEffect, useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';

type Business = Exclude<keyof LegalSettings, 'grievance'>;
type Officer = keyof LegalSettings['grievance'];
const BUSINESS: [Business, MessageKey][] = [
  ['legalName', 'admin.legalName'],
  ['businessType', 'admin.businessType'],
  ['address', 'admin.legalAddress'],
  ['gstin', 'admin.gstin'],
  ['udyam', 'admin.udyam'],
  ['fssai', 'admin.fssai'],
  ['jurisdiction', 'admin.jurisdiction'],
];
const OFFICER: [Officer, MessageKey, string][] = [
  ['name', 'admin.personName', 'text'],
  ['designation', 'admin.designation', 'text'],
  ['phone', 'admin.grievancePhone', 'tel'],
  ['email', 'admin.grievanceEmail', 'email'],
  ['hours', 'admin.grievanceHours', 'text'],
];

/** Seller details + grievance officer (shown on the Grievance page and footer). */
export default function LegalPage() {
  const { t } = useI18n();
  const { api } = useSession();
  const [v, setV] = useState<LegalSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  useEffect(() => {
    api
      .get<LegalSettings>('/admin/settings/legal')
      .then((r) =>
        setV({
          ...r,
          grievance: { ...r.grievance, phone: r.grievance.phone.replace(/^\+91/, '') },
        }),
      )
      .catch((e: unknown) => setError(apiMessage(e, t('errors.generic'))));
  }, [api, t]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!v) return;
    setBusy(true);
    setError(null);
    setOk(false);
    try {
      await api.put('/admin/settings/legal', v);
      setOk(true);
    } catch (err) {
      setError(apiMessage(err, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  };

  if (!v) return error ? <Notice kind="error">{error}</Notice> : <p>{t('common.loading')}</p>;
  return (
    <form onSubmit={submit} className="flex max-w-3xl flex-col gap-4" noValidate>
      <p className="text-sm text-text-muted">{t('admin.legalHint')}</p>
      <Card className="flex flex-col gap-4">
        <h2 className="font-bold">{t('admin.business')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {BUSINESS.map(([k, label]) => (
            <label
              key={k}
              className={
                k === 'address' ? 'flex flex-col gap-1 sm:col-span-2' : 'flex flex-col gap-1'
              }
            >
              <span className="text-sm font-semibold">{t(label)}</span>
              <Input
                value={v[k]}
                maxLength={k === 'address' ? 300 : 120}
                className={k === 'gstin' ? 'uppercase' : undefined}
                onChange={(e) => setV({ ...v, [k]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </Card>
      <Card className="flex flex-col gap-4">
        <h2 className="font-bold">{t('admin.grievanceOfficer')}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {OFFICER.map(([k, label, type]) => (
            <label key={k} className="flex flex-col gap-1">
              <span className="text-sm font-semibold">{t(label)}</span>
              <Input
                type={type}
                value={v.grievance[k]}
                maxLength={120}
                onChange={(e) => setV({ ...v, grievance: { ...v.grievance, [k]: e.target.value } })}
              />
            </label>
          ))}
        </div>
      </Card>
      {error && <Notice kind="error">{error}</Notice>}
      {ok && <Notice kind="ok">{t('admin.saved')}</Notice>}
      <Button type="submit" className="self-start" disabled={busy}>
        {t('admin.save')}
      </Button>
    </form>
  );
}
