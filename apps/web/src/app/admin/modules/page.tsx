'use client';

import type { AdminModules, ModuleKey } from '@nextzen/shared';
import { useEffect, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';

/** Grid: modules × (all-cities default + each city). A city's own switch beats the default. */
export default function ModulesPage() {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const [d, setD] = useState<AdminModules | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<AdminModules>('/admin/modules')
      .then(setD)
      .catch((e: unknown) => setError(apiMessage(e, t('errors.generic'))));
  }, [api, t]);

  const run = async (fn: () => Promise<AdminModules>) => {
    setBusy(true);
    setError(null);
    try {
      setD(await fn());
    } catch (e) {
      setError(apiMessage(e, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  };

  if (!d) return error ? <Notice kind="error">{error}</Notice> : <p>{t('common.loading')}</p>;
  const flag = (m: ModuleKey, cityId: string | null) =>
    d.flags.find((f) => f.module === m && f.cityId === cityId);
  const effective = (m: ModuleKey, cityId: string | null) =>
    flag(m, cityId)?.enabled ?? (cityId ? (flag(m, null)?.enabled ?? false) : false);
  const cityName = (c: AdminModules['cities'][number]) => (locale === 'hi' ? c.nameHi : c.nameEn);
  const columns: { id: string | null; label: string; live?: boolean }[] = [
    { id: null, label: t('admin.allCities') },
    ...d.cities.map((c) => ({ id: c.id, label: cityName(c), live: c.isActive })),
  ];

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-muted">{t('admin.moduleHint')}</p>
      {error && <Notice kind="error">{error}</Notice>}
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="border-b border-border">
            <tr>
              <th className="sticky left-0 bg-surface px-4 py-2 text-left" />
              {columns.map((c) => (
                <th key={c.id ?? 'all'} className="px-3 py-2 text-center font-semibold">
                  <span className="block whitespace-nowrap">{c.label}</span>
                  {c.id && (
                    <label className="mt-1 inline-flex items-center gap-1 text-xs font-normal text-text-muted">
                      <input
                        type="checkbox"
                        checked={Boolean(c.live)}
                        disabled={busy}
                        onChange={(e) =>
                          void run(() =>
                            api.patch<AdminModules>(`/admin/cities/${c.id}`, {
                              isActive: e.target.checked,
                            }),
                          )
                        }
                      />
                      {t('admin.cityLive')}
                    </label>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {d.modules.map((m) => (
              <tr key={m}>
                <th className="sticky left-0 bg-surface px-4 py-2 text-left font-semibold whitespace-nowrap">
                  {t(`modules.${m}`)}
                </th>
                {columns.map((c) => {
                  const own = flag(m, c.id);
                  const on = effective(m, c.id);
                  return (
                    <td key={c.id ?? 'all'} className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        className={own || !c.id ? 'size-5' : 'size-5 opacity-50'}
                        aria-label={`${t(`modules.${m}`)} — ${c.label}`}
                        checked={on}
                        disabled={busy}
                        title={!own && c.id ? t('admin.allCities') : undefined}
                        onChange={(e) =>
                          void run(() =>
                            api.put<AdminModules>('/admin/modules', {
                              module: m,
                              cityId: c.id,
                              enabled: e.target.checked,
                            }),
                          )
                        }
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
