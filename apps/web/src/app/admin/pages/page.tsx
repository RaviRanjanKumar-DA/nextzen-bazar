'use client';

import {
  formatDateTimeIST,
  type PageContent,
  type PageSlug,
  type PublicPage,
} from '@nextzen/shared';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { apiMessage } from '@/lib/admin';
import { pageHref } from '@/lib/pages';

type Item = {
  slug: PageSlug;
  title: string;
  titleHi: string;
  isDraft: boolean;
  updatedAt: string | null;
};
const area = 'min-h-64 w-full rounded-md border border-border bg-surface p-3 text-sm leading-6';

export default function PagesAdmin() {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const [items, setItems] = useState<Item[]>([]);
  const [slug, setSlug] = useState<PageSlug>('about');
  const [form, setForm] = useState<PageContent | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const loadList = useCallback(
    () =>
      api
        .get<Item[]>('/admin/pages')
        .then(setItems)
        .catch((e: unknown) => setError(apiMessage(e, t('errors.generic')))),
    [api, t],
  );
  useEffect(() => {
    void loadList();
  }, [loadList]);
  useEffect(() => {
    setForm(null);
    setOk(false);
    api
      .get<PublicPage>(`/pages/${slug}`, { auth: false })
      .then((p) => setForm({ hi: p.hi, en: p.en }))
      .catch((e: unknown) => setError(apiMessage(e, t('errors.generic'))));
  }, [api, slug, t]);

  const set = (lang: 'hi' | 'en', key: 'title' | 'body', v: string) =>
    form && setForm({ ...form, [lang]: { ...form[lang], [key]: v } });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setError(null);
    setOk(false);
    try {
      await api.put(`/admin/pages/${slug}`, form);
      setOk(true);
      await loadList();
    } catch (err) {
      setError(apiMessage(err, t('errors.generic')));
    } finally {
      setBusy(false);
    }
  };

  const current = items.find((i) => i.slug === slug);
  return (
    <div className="flex flex-col gap-4 lg:flex-row">
      <nav className="flex flex-wrap gap-2 lg:w-56 lg:flex-col">
        {items.map((i) => (
          <button
            key={i.slug}
            type="button"
            onClick={() => setSlug(i.slug)}
            aria-current={i.slug === slug ? 'page' : undefined}
            className={
              'rounded-md px-3 py-2 text-left whitespace-nowrap ' +
              (i.slug === slug ? 'bg-primary text-on-primary' : 'hover:bg-surface-alt')
            }
          >
            {locale === 'hi' ? i.titleHi : i.title}
            {i.isDraft && <span className="ml-1 text-xs opacity-75">•</span>}
          </button>
        ))}
      </nav>
      <form onSubmit={save} className="flex flex-1 flex-col gap-4" noValidate>
        {current && (
          <p className="text-sm text-text-muted">
            {current.isDraft ? (
              <span className="font-semibold text-warning">{t('admin.draft')}</span>
            ) : (
              t('admin.lastSaved', { date: formatDateTimeIST(current.updatedAt!, locale) })
            )}{' '}
            ·{' '}
            <Link href={pageHref(slug)} target="_blank" className="text-primary hover:underline">
              {t('admin.viewPage')} ↗
            </Link>
          </p>
        )}
        {!form ? (
          <p className="text-text-muted">{t('common.loading')}</p>
        ) : (
          (['hi', 'en'] as const).map((lang) => (
            <Card key={lang} className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-sm font-semibold">
                  {t(lang === 'hi' ? 'admin.titleHi' : 'admin.titleEn')}
                </span>
                <Input
                  value={form[lang].title}
                  onChange={(e) => set(lang, 'title', e.target.value)}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm font-semibold">
                  {t(lang === 'hi' ? 'admin.bodyHi' : 'admin.bodyEn')}
                </span>
                <textarea
                  className={area}
                  value={form[lang].body}
                  lang={lang}
                  onChange={(e) => set(lang, 'body', e.target.value)}
                />
              </label>
            </Card>
          ))
        )}
        <p className="text-xs text-text-muted">{t('admin.formatHint')}</p>
        {error && <Notice kind="error">{error}</Notice>}
        {ok && <Notice kind="ok">{t('admin.saved')}</Notice>}
        <Button type="submit" className="self-start" disabled={busy || !form}>
          {t('admin.save')}
        </Button>
      </form>
    </div>
  );
}
