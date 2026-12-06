'use client';

import type { AdminRole } from '@nextzen/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';
import { formatPhone } from '@/lib/auth-utils';

type Row = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  roles: string[];
  status: string;
  lastLoginAt: string | null;
  twoFactorEnabled: boolean;
};

export default function UsersPage() {
  const { t } = useI18n();
  const { api, permissions } = useSession();
  const canManage = permissions.includes('users.manage');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (query: string) => {
      try {
        const r = await api.get<{ items: Row[] }>('/admin/users', {
          query: { q: query || undefined, pageSize: 50 },
        });
        setRows(r.items);
      } catch (e) {
        setError(apiMessage(e, t('errors.generic')));
      }
    },
    [api, t],
  );
  useEffect(() => {
    void load('');
    api
      .get<AdminRole[]>('/admin/roles')
      .then(setRoles)
      .catch(() => undefined);
  }, [api, load]);

  const change = async (id: string, role: string, add: boolean) => {
    setError(null);
    try {
      const u = add
        ? await api.post<Row>(`/admin/users/${id}/roles`, { role })
        : await api.delete<Row>(`/admin/users/${id}/roles/${role}`);
      setRows((rs) => rs.map((r) => (r.id === id ? { ...r, roles: u.roles } : r)));
    } catch (e) {
      setError(apiMessage(e, t('errors.generic')));
    }
  };
  const resetTwoFactor = async (id: string) => {
    if (!window.confirm(t('admin.confirmReset2fa'))) return;
    setError(null);
    try {
      const u = await api.post<Row>(`/admin/users/${id}/2fa/reset`);
      setRows((rs) => rs.map((r) => (r.id === id ? u : r)));
    } catch (e) {
      setError(apiMessage(e, t('errors.generic')));
    }
  };
  const nameOf = (key: string) => roles.find((r) => r.key === key)?.name ?? key;

  return (
    <div className="flex flex-col gap-4">
      {canManage && (
        <AddStaff
          roles={roles}
          onAdded={(u) => setRows((rs) => [u, ...rs.filter((r) => r.id !== u.id)])}
        />
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void load(q);
        }}
      >
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t('admin.searchUsers')}
        />
        <Button type="submit">{t('common.search')}</Button>
      </form>
      {error && <Notice kind="error">{error}</Notice>}
      <ul className="flex flex-col gap-3">
        {rows.map((u) => (
          <li key={u.id}>
            <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-48">
                <p className="font-semibold">{u.name ?? formatPhone(u.phone) ?? u.email}</p>
                <p className="text-sm text-text-muted">
                  {[formatPhone(u.phone), u.email].filter(Boolean).join(' · ')}
                </p>
                <p className="mt-1 flex flex-wrap gap-2 text-xs">
                  {!u.lastLoginAt && <span className="text-text-muted">{t('admin.never')}</span>}
                  {u.twoFactorEnabled && (
                    <span className="rounded-full bg-success/15 px-2 text-success">
                      {t('admin.twoFactorOn')}
                    </span>
                  )}
                  {u.status === 'blocked' && (
                    <span className="rounded-full bg-danger/15 px-2 text-danger">
                      {t('admin.blockedUsers')}
                    </span>
                  )}
                </p>
              </div>
              <div className="flex flex-1 flex-wrap gap-2">
                {u.roles.map((r) => (
                  <span
                    key={r}
                    className="inline-flex items-center gap-1 rounded-full bg-surface-alt px-3 py-1 text-sm"
                  >
                    {nameOf(r)}
                    {canManage && r !== 'super_admin' && (
                      <button
                        type="button"
                        aria-label={`${t('admin.remove')} ${nameOf(r)}`}
                        className="text-text-muted hover:text-danger"
                        onClick={() => void change(u.id, r, false)}
                      >
                        ×
                      </button>
                    )}
                  </span>
                ))}
              </div>
              {canManage && (
                <div className="flex gap-2">
                  <select
                    aria-label={t('admin.addRole')}
                    className="min-h-9 rounded-md border border-border bg-surface px-2 text-sm"
                    value={pick[u.id] ?? ''}
                    onChange={(e) => setPick((p) => ({ ...p, [u.id]: e.target.value }))}
                  >
                    <option value="">{t('admin.addRole')}</option>
                    {roles
                      .filter((r) => r.key !== 'super_admin' && !u.roles.includes(r.key))
                      .map((r) => (
                        <option key={r.key} value={r.key}>
                          {r.name}
                        </option>
                      ))}
                  </select>
                  <Button
                    size="sm"
                    disabled={!pick[u.id]}
                    onClick={() => void change(u.id, pick[u.id]!, true)}
                  >
                    {t('admin.add')}
                  </Button>
                  {u.twoFactorEnabled && (
                    <Button size="sm" variant="ghost" onClick={() => void resetTwoFactor(u.id)}>
                      {t('admin.reset2fa')}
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

/** Add a staff member by phone before their first login. */
function AddStaff({ roles, onAdded }: { roles: AdminRole[]; onAdded: (u: Row) => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const choices = roles.filter((r) => !['super_admin', 'customer'].includes(r.key));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setOk(false);
    try {
      const u = await api.post<Row>('/admin/users', {
        phone,
        name: name.trim() || undefined,
        roles: picked,
      });
      onAdded(u);
      setOk(true);
      setPhone('');
      setName('');
      setPicked([]);
    } catch (err) {
      setError(apiMessage(err, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  };

  if (!open)
    return (
      <Button variant="outline" className="self-start" onClick={() => setOpen(true)}>
        + {t('admin.addStaff')}
      </Button>
    );
  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <h2 className="font-bold">{t('admin.addStaff')}</h2>
        <p className="text-sm text-text-muted">{t('admin.addStaffHint')}</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">{t('auth.phoneLabel')}</span>
            <Input
              type="tel"
              inputMode="numeric"
              maxLength={14}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t('auth.phonePlaceholder')}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">{t('admin.staffName')}</span>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        </div>
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-1 text-sm font-semibold">{t('admin.pickRoles')}</legend>
          {choices.map((r) => (
            <label
              key={r.key}
              className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1 text-sm"
            >
              <input
                type="checkbox"
                checked={picked.includes(r.key)}
                onChange={(e) =>
                  setPicked((p) =>
                    e.target.checked ? [...p, r.key] : p.filter((x) => x !== r.key),
                  )
                }
              />
              {r.name}
            </label>
          ))}
        </fieldset>
        {error && <Notice kind="error">{error}</Notice>}
        {ok && <Notice kind="ok">{t('admin.invited')}</Notice>}
        <div className="flex gap-2">
          <Button type="submit" disabled={busy || !phone || !picked.length}>
            {t('admin.add')}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            {t('security.cancel')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
