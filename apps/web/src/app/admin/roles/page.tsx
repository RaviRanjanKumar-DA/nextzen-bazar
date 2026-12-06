'use client';

import type { AdminRole, PermissionInfo } from '@nextzen/shared';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';

type Draft = { key?: string; name: string; description: string; permissions: string[] };

export default function RolesPage() {
  const { t } = useI18n();
  const { api, permissions: mine } = useSession();
  const canEdit = mine.includes('roles.manage');
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [perms, setPerms] = useState<PermissionInfo[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const load = useCallback(async () => {
    const [r, p] = await Promise.all([
      api.get<AdminRole[]>('/admin/roles'),
      api.get<PermissionInfo[]>('/admin/permissions'),
    ]);
    setRoles(r);
    setPerms(p);
  }, [api]);
  useEffect(() => {
    load().catch((e: unknown) => setError(apiMessage(e, t('errors.generic'))));
  }, [load, t]);

  // Group "orders.read.all" under "orders"
  const groups = useMemo(() => {
    const m = new Map<string, PermissionInfo[]>();
    for (const p of perms) m.set(p.key.split('.')[0]!, [...(m.get(p.key.split('.')[0]!) ?? []), p]);
    return [...m.entries()];
  }, [perms]);

  const save = async () => {
    if (!draft) return;
    setError(null);
    setOk(false);
    try {
      const body = {
        name: draft.name,
        description: draft.description,
        permissions: draft.permissions,
      };
      if (draft.key) await api.patch(`/admin/roles/${draft.key}`, body);
      else await api.post('/admin/roles', body);
      setDraft(null);
      setOk(true);
      await load();
    } catch (e) {
      setError(apiMessage(e, t('errors.generic')));
    }
  };
  const remove = async (key: string) => {
    if (!window.confirm(t('admin.confirmDelete'))) return;
    setError(null);
    try {
      await api.delete(`/admin/roles/${key}`);
      await load();
    } catch (e) {
      setError(apiMessage(e, t('errors.generic')));
    }
  };
  const toggle = (k: string) =>
    setDraft(
      (d) =>
        d && {
          ...d,
          permissions: d.permissions.includes(k)
            ? d.permissions.filter((x) => x !== k)
            : [...d.permissions, k],
        },
    );

  return (
    <div className="flex flex-col gap-4">
      {canEdit && !draft && (
        <Button
          className="self-start"
          onClick={() => setDraft({ name: '', description: '', permissions: [] })}
        >
          + {t('admin.newRole')}
        </Button>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {ok && <Notice kind="ok">{t('admin.saved')}</Notice>}

      {draft && (
        <Card className="flex flex-col gap-4">
          <h2 className="text-lg font-bold">
            {draft.key ? t('admin.editRole') : t('admin.newRole')}
          </h2>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">{t('admin.roleName')}</span>
            <Input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold">{t('admin.description')}</span>
            <Input
              value={draft.description}
              onChange={(e) => setDraft({ ...draft, description: e.target.value })}
            />
          </label>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 font-semibold">{t('admin.permissions')}</legend>
            {groups.map(([g, items]) => (
              <div key={g} className="rounded-md border border-border p-3">
                <p className="mb-2 text-sm font-bold text-text-muted uppercase">{g}</p>
                <div className="grid gap-1 sm:grid-cols-2">
                  {items.map((p) => (
                    <label key={p.key} className="flex items-start gap-2 text-sm" title={p.key}>
                      <input
                        type="checkbox"
                        className="mt-1 size-4 accent-primary"
                        checked={draft.permissions.includes(p.key)}
                        disabled={!mine.includes(p.key)}
                        onChange={() => toggle(p.key)}
                      />
                      <span>{p.description ?? p.key}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </fieldset>
          <div className="flex gap-2">
            <Button onClick={() => void save()} disabled={draft.name.trim().length < 2}>
              {t('admin.save')}
            </Button>
            <Button variant="outline" onClick={() => setDraft(null)}>
              {t('common.cancel')}
            </Button>
          </div>
        </Card>
      )}

      <ul className="grid gap-3 sm:grid-cols-2">
        {roles.map((r) => (
          <li key={r.key}>
            <Card className="flex h-full flex-col gap-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold">{r.name}</p>
                  <p className="text-xs text-text-muted">
                    {r.key} · {r.isSystem ? t('admin.builtIn') : t('admin.custom')} ·{' '}
                    {t('admin.usersCount', { count: r.userCount })}
                  </p>
                </div>
              </div>
              {r.description && <p className="text-sm text-text-muted">{r.description}</p>}
              <p className="text-sm">
                {r.key === 'super_admin'
                  ? t('admin.ownerNote')
                  : `${t('admin.permissions')}: ${r.permissions.length}`}
              </p>
              {canEdit && r.key !== 'super_admin' && (
                <div className="mt-auto flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setDraft({
                        key: r.key,
                        name: r.name,
                        description: r.description ?? '',
                        permissions: r.permissions,
                      })
                    }
                  >
                    {t('admin.editRole')}
                  </Button>
                  {!r.isSystem && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-danger"
                      onClick={() => void remove(r.key)}
                    >
                      {t('admin.delete')}
                    </Button>
                  )}
                </div>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
