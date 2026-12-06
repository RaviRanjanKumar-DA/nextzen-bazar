'use client';

import type { AiProviderStatus } from '@nextzen/shared';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';

type Edit = { apiKey: string; model: string; baseUrl: string; enabled: boolean };

function ProviderCard({
  p,
  onChange,
}: {
  p: AiProviderStatus;
  onChange: (p: AiProviderStatus) => void;
}) {
  const { t } = useI18n();
  const { api } = useSession();
  const [e, setE] = useState<Edit>({
    apiKey: '',
    model: p.model,
    baseUrl: p.baseUrl,
    enabled: p.enabled,
  });
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<AiProviderStatus>) => {
    setBusy(true);
    setMsg(null);
    try {
      const next = await fn();
      onChange(next);
      setE({ apiKey: '', model: next.model, baseUrl: next.baseUrl, enabled: next.enabled });
      setMsg({ kind: 'ok', text: t('admin.saved') });
    } catch (err) {
      setMsg({ kind: 'error', text: apiMessage(err, t('errors.generic')) });
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    run(() =>
      api.put<AiProviderStatus>(`/admin/ai/providers/${p.id}`, {
        ...(e.apiKey ? { apiKey: e.apiKey } : {}),
        model: e.model,
        enabled: e.enabled,
        ...(p.id === 'custom' ? { baseUrl: e.baseUrl } : {}),
      }),
    );

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{p.name}</h2>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            className="size-4 accent-primary"
            checked={e.enabled}
            onChange={(ev) => setE({ ...e, enabled: ev.target.checked })}
          />
          {t('admin.enabled')}
        </label>
      </div>
      <p className="text-sm text-text-muted">
        {p.hasKey ? t('admin.keySaved', { last4: p.last4 ?? '' }) : t('admin.noKey')}
      </p>
      <Input
        type="password"
        autoComplete="off"
        aria-label={t('admin.newKey')}
        placeholder={t('admin.newKey')}
        value={e.apiKey}
        onChange={(ev) => setE({ ...e, apiKey: ev.target.value })}
      />
      <Input
        aria-label={t('admin.model')}
        placeholder={t('admin.model')}
        value={e.model}
        onChange={(ev) => setE({ ...e, model: ev.target.value })}
      />
      {p.id === 'custom' && (
        <Input
          type="url"
          aria-label={t('admin.baseUrl')}
          placeholder={`${t('admin.baseUrl')} (https://…/v1)`}
          value={e.baseUrl}
          onChange={(ev) => setE({ ...e, baseUrl: ev.target.value })}
        />
      )}
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      <div className="flex gap-2">
        <Button size="sm" onClick={() => void save()} disabled={busy}>
          {t('admin.save')}
        </Button>
        {p.hasKey && (
          <Button
            size="sm"
            variant="ghost"
            className="text-danger"
            disabled={busy}
            onClick={() =>
              window.confirm(t('admin.confirmDelete')) &&
              void run(() => api.delete<AiProviderStatus>(`/admin/ai/providers/${p.id}/key`))
            }
          >
            {t('admin.deleteKey')}
          </Button>
        )}
      </div>
    </Card>
  );
}

export default function AiKeysPage() {
  const { t } = useI18n();
  const { api } = useSession();
  const [list, setList] = useState<AiProviderStatus[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api
      .get<AiProviderStatus[]>('/admin/ai/providers')
      .then(setList)
      .catch((e: unknown) => setError(apiMessage(e, t('errors.generic'))));
  }, [api, t]);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-text-muted">{t('admin.aiNote')}</p>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="grid gap-3 sm:grid-cols-2">
        {list.map((p) => (
          <ProviderCard
            key={p.id}
            p={p}
            onChange={(n) => setList((l) => l.map((x) => (x.id === n.id ? n : x)))}
          />
        ))}
      </div>
    </div>
  );
}
