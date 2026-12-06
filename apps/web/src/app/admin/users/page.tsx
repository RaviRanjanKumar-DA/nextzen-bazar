'use client';

import type { AdminRole } from '@nextzen/shared';
import { useCallback, useEffect, useState } from 'react';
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
  const nameOf = (key: string) => roles.find((r) => r.key === key)?.name ?? key;

  return (
    <div className="flex flex-col gap-4">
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
                </div>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
