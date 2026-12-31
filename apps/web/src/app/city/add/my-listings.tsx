'use client';

import { MAX_OWN_LISTINGS, type OwnListingOptions, type OwnListingView } from '@nextzen/shared';
import Link from 'next/link';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { addressLine, localName } from '@/lib/directory';
import { useAction, useLoad } from '@/lib/use-load';
import { cn } from '@/lib/utils';
import { ListingForm } from './listing-form';

/** The form, with the person's own listings above it once they have some. */
export function MyListings() {
  const { t } = useI18n();
  const { status } = useSession();
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [sent, setSent] = useState(false);
  const { data, error, reload } = useLoad('my-listings', async (a) => {
    const [listings, options] = await Promise.all([
      a.get<OwnListingView[]>('/my/listings'),
      a.get<OwnListingOptions>('/my/listings/options'),
    ]);
    return { listings, options };
  });

  if (status === 'out')
    return (
      <Link
        href="/login?next=/city/add"
        className={cn(buttonVariants({ size: 'lg' }), 'self-start')}
      >
        {t('auth.loginTitle')}
      </Link>
    );
  if (error) return <Notice kind="error">{error}</Notice>;
  if (!data) return <p className="text-text-muted">{t('common.loading')}</p>;

  const { listings, options } = data;
  const open = editing ?? (listings.length ? null : 'new');
  const done = () => {
    setEditing(null);
    setSent(true);
    void reload();
  };
  const start = (id: string) => {
    setSent(false);
    setEditing(id);
  };
  return (
    <>
      {sent && <Notice kind="ok">{t('directory.addSent')}</Notice>}
      {listings.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">{t('directory.myListings')}</h2>
          {listings.map((l) =>
            open === l.id ? (
              <Card key={l.id}>
                <ListingForm
                  listing={l}
                  options={options}
                  onSaved={done}
                  onCancel={() => setEditing(null)}
                />
              </Card>
            ) : (
              <MyListing
                key={l.id}
                listing={l}
                onEdit={() => start(l.id)}
                onRemoved={() => void reload()}
              />
            ),
          )}
        </section>
      )}
      {open === 'new' ? (
        <Card>
          <ListingForm
            options={options}
            onSaved={done}
            onCancel={listings.length ? () => setEditing(null) : undefined}
          />
        </Card>
      ) : (
        listings.length < MAX_OWN_LISTINGS && (
          <Button variant="outline" className="self-start" onClick={() => start('new')}>
            {t('directory.addAnother')}
          </Button>
        )
      )}
    </>
  );
}

function MyListing({
  listing: l,
  onEdit,
  onRemoved,
}: {
  listing: OwnListingView;
  onEdit: () => void;
  onRemoved: () => void;
}) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const remove = () => {
    if (!window.confirm(t('directory.removeConfirm'))) return;
    void run(() => api.delete(`/my/listings/${l.id}`)).then((ok) => ok && onRemoved());
  };
  return (
    <Card className="flex flex-col gap-2">
      <p
        className={cn(
          'text-sm font-semibold',
          l.status === 'published'
            ? 'text-success'
            : l.status === 'pending'
              ? 'text-text-muted'
              : 'text-danger',
        )}
      >
        {t(`directory.status_${l.status}`)}
      </p>
      <h3 className="text-lg font-bold break-words">{l.name}</h3>
      <p className="break-words text-text-muted">
        {localName(l.category, locale)} · {addressLine(l, locale)}, {localName(l.city, locale)} ·{' '}
        {formatPhone(l.phone)}
      </p>
      {l.statusReason && <p className="text-danger">{l.statusReason}</p>}
      {error && <Notice kind="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        {l.status === 'published' && (
          <Link
            href={`/city/${l.city.slug}/${l.id}`}
            className={buttonVariants({ size: 'sm', variant: 'outline' })}
          >
            {t('directory.view')}
          </Link>
        )}
        {l.status !== 'hidden' && (
          <Button size="sm" variant="outline" onClick={onEdit}>
            {t('directory.edit')}
          </Button>
        )}
        <Button size="sm" variant="ghost" disabled={busy} onClick={remove}>
          {t('directory.remove')}
        </Button>
      </div>
    </Card>
  );
}
