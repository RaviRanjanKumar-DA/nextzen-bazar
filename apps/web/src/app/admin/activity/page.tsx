'use client';

import { formatDateTimeIST } from '@nextzen/shared';
import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';
import { formatPhone } from '@/lib/auth-utils';

type Log = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  ip: string | null;
  before: unknown;
  after: unknown;
  createdAt: string;
  actor: { id: string; name: string | null; phone: string | null } | null;
};
const PAGE_SIZE = 25;

/** Who did what, when — newest first. Read-only. */
export default function ActivityPage() {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: Log[]; total: number } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (p: number, a: string) => {
      setError(null);
      try {
        setData(
          await api.get('/admin/audit-logs', {
            query: { page: p, pageSize: PAGE_SIZE, action: a.trim() || undefined },
          }),
        );
        setPage(p);
      } catch (e) {
        setError(apiMessage(e, t('errors.generic')));
      }
    },
    [api, t],
  );
  useEffect(() => {
    void load(1, '');
  }, [load]);

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void load(1, action);
        }}
      >
        <Input
          value={action}
          onChange={(e) => setAction(e.target.value)}
          placeholder={t('admin.filterAction')}
          aria-label={t('admin.filterAction')}
        />
        <Button type="submit">{t('common.search')}</Button>
      </form>
      {error && <Notice kind="error">{error}</Notice>}
      {!data ? (
        <p className="text-text-muted">{t('common.loading')}</p>
      ) : !data.items.length ? (
        <p className="text-text-muted">{t('admin.noResults')}</p>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-text-muted">
              <tr>
                <th className="px-4 py-2">{t('admin.when')}</th>
                <th className="px-4 py-2">{t('admin.who')}</th>
                <th className="px-4 py-2">{t('admin.action')}</th>
                <th className="px-4 py-2">{t('admin.details')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.items.map((l) => (
                <tr key={l.id} className="align-top">
                  <td className="px-4 py-2 whitespace-nowrap">
                    {formatDateTimeIST(l.createdAt, locale)}
                  </td>
                  <td className="px-4 py-2">
                    {l.actor ? (l.actor.name ?? formatPhone(l.actor.phone)) : '—'}
                    {l.ip && <span className="block text-xs text-text-muted">{l.ip}</span>}
                  </td>
                  <td className="px-4 py-2 font-mono">{l.action}</td>
                  <td className="px-4 py-2">
                    {l.before !== null || l.after !== null ? (
                      <button
                        type="button"
                        className="text-primary hover:underline"
                        aria-expanded={open === l.id}
                        onClick={() => setOpen(open === l.id ? null : l.id)}
                      >
                        {l.entityType}
                      </button>
                    ) : (
                      l.entityType
                    )}
                    {open === l.id && (
                      <pre className="mt-2 max-w-md overflow-x-auto rounded bg-surface-alt p-2 text-xs">
                        {JSON.stringify({ before: l.before, after: l.after }, null, 2)}
                      </pre>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {data && pages > 1 && (
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => void load(page - 1, action)}
          >
            {t('admin.prev')}
          </Button>
          <span className="text-sm text-text-muted">{t('admin.pageOf', { page, pages })}</span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pages}
            onClick={() => void load(page + 1, action)}
          >
            {t('admin.next')}
          </Button>
        </div>
      )}
    </div>
  );
}
