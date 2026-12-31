'use client';

import {
  DIRECTORY_STATUSES,
  formatDateIST,
  LAUNCH_CITIES,
  telLink,
  type AdminListingView,
  type DirectoryDecision,
  type DirectoryStatus,
  type Paged,
} from '@nextzen/shared';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Pager } from '@/components/shop/pager';
import { ReasonForm } from '@/components/shop/reason-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { controlClass } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { addressLine, localName } from '@/lib/directory';
import { useAction, useLoad } from '@/lib/use-load';

type Ask = { status: 'rejected' | 'hidden'; id: string; seen: string };

function ListingRow({ l, onChange }: { l: AdminListingView; onChange: () => void }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [ask, setAsk] = useState<Ask | null>(null);
  const decide = (id: string, d: DirectoryDecision) =>
    void run(() => api.post(`/admin/directory/${id}/status`, d)).then((ok) => {
      if (!ok) return;
      setAsk(null);
      onChange();
    });
  const who = l.submittedBy && [l.submittedBy.name, formatPhone(l.submittedBy.phone)];
  const place =
    l.lat !== null && l.lng !== null
      ? `${l.lat},${l.lng}`
      : [l.name, l.address, l.city.nameEn].filter(Boolean).join(', ');
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <p className="text-sm text-text-muted">
          {l.category.icon} {localName(l.category, locale)} · {localName(l.city, locale)} ·{' '}
          {formatDateIST(l.updatedAt, locale)}
        </p>
        <h2 className="text-lg font-bold break-words">{l.name}</h2>
        <p className="break-words">{addressLine(l, locale) || t('directory.noAddress')}</p>
        <p className="flex flex-wrap gap-x-4">
          {l.phone ? (
            <a href={telLink(l.phone)} className="text-primary hover:underline">
              {formatPhone(l.phone)}
            </a>
          ) : (
            <span className="text-text-muted">{t('directory.noPhone')}</span>
          )}
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline"
          >
            {t('directory.openMap')}
          </a>
        </p>
        <p className="text-sm text-text-muted">
          {who ? t('directory.sentBy', { who: who.filter(Boolean).join(', ') }) : l.source}
        </p>
        {l.statusReason && <p className="text-sm text-danger">{l.statusReason}</p>}
      </div>
      {l.similar.length > 0 && (
        <div className="rounded-md bg-surface-alt p-3 text-sm">
          <p className="font-semibold">{t('directory.similar')}</p>
          <ul className="mt-1 flex flex-col gap-2">
            {l.similar.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words">
                  {[s.name, s.address, formatPhone(s.phone)].filter(Boolean).join(' · ')}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setAsk({ status: 'hidden', id: s.id, seen: s.updatedAt })}
                >
                  {t('directory.hide')}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {ask ? (
        <ReasonForm
          key={ask.id + ask.status}
          label={t('directory.reason')}
          action={t(ask.status === 'hidden' ? 'directory.hide' : 'directory.reject')}
          busy={busy}
          onCancel={() => setAsk(null)}
          onSubmit={(reason) => decide(ask.id, { status: ask.status, seen: ask.seen, reason })}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          {l.status !== 'published' && (
            <Button
              size="sm"
              disabled={busy}
              onClick={() => decide(l.id, { status: 'published', seen: l.updatedAt })}
            >
              {t('directory.approve')}
            </Button>
          )}
          {l.status === 'pending' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAsk({ status: 'rejected', id: l.id, seen: l.updatedAt })}
            >
              {t('directory.reject')}
            </Button>
          )}
          {l.status !== 'hidden' && l.status !== 'pending' && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setAsk({ status: 'hidden', id: l.id, seen: l.updatedAt })}
            >
              {t('directory.hide')}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}

/** Approve free listings from owners, and hide wrong entries or ones people ask us to remove. */
export default function AdminDirectory() {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState<DirectoryStatus>('pending');
  const [city, setCity] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`${status}-${city}-${q}-${page}`, (a) =>
    a.get<Paged<AdminListingView>>('/admin/directory', {
      query: { status, city: city || undefined, q: q || undefined, page },
    }),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {DIRECTORY_STATUSES.map((s) => (
          <Button
            key={s}
            size="sm"
            aria-pressed={s === status}
            variant={s === status ? 'primary' : 'outline'}
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
          >
            {t(`directory.status_${s}`)}
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Input
          type="search"
          className="max-w-xs"
          aria-label={t('common.search')}
          placeholder={t('common.search')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
        <select
          aria-label={t('shop.city')}
          value={city}
          onChange={(e) => {
            setCity(e.target.value);
            setPage(1);
          }}
          className={`${controlClass} max-w-48`}
        >
          <option value="">{t('shop.city')}</option>
          {LAUNCH_CITIES.map((c) => (
            <option key={c.slug} value={c.slug}>
              {localName(c, locale)}
            </option>
          ))}
        </select>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {data && !data.total && <p className="text-text-muted">{t('admin.noResults')}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {data?.items.map((l) => (
          <ListingRow key={l.id} l={l} onChange={() => void reload()} />
        ))}
      </div>
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
