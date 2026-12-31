'use client';

import {
  formatDateIST,
  telLink,
  type Paged,
  type ProviderDecision,
  type ProviderView,
  type ServiceCategoryCard,
  type VendorStatus,
} from '@nextzen/shared';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { SkillPicker } from '@/components/services/skill-picker';
import { useSession } from '@/components/session-provider';
import { WorkerPhoto } from '@/components/services/worker-photo';
import { Rating } from '@/components/shop/bits';
import { Pager } from '@/components/shop/pager';
import { ReasonForm } from '@/components/shop/reason-form';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { cityName } from '@/lib/shop-utils';
import { useAction, useLoad } from '@/lib/use-load';

const STATUSES = ['pending', 'approved', 'suspended', 'rejected'] as const;

function ProviderCard({ p, onChange }: { p: ProviderView; onChange: () => void }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState<'rejected' | 'suspended' | 'skills' | null>(null);
  const [idChecked, setIdChecked] = useState(false);
  const [skills, setSkills] = useState(p.skills.map((s) => s.id));
  const cats = useLoad(asking === 'skills' ? p.city : null, (a) =>
    a.get<ServiceCategoryCard[]>('/services/categories', { query: { city: p.city } }),
  );
  const decide = (d: ProviderDecision) =>
    void run(() => api.post(`/admin/services/providers/${p.id}/status`, d)).then(
      (ok) => ok && onChange(),
    );
  const photo = (ok: boolean) =>
    void run(() =>
      api.post(`/admin/services/providers/${p.id}/photo`, { photoId: p.photoId, ok }),
    ).then((done) => done && onChange());
  return (
    <Card className="flex flex-col gap-3">
      <div className="flex gap-3">
        {p.photoId && <WorkerPhoto id={p.photoId} name={p.name} big />}
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold">
            {p.name} <Rating t={t} value={p.rating} count={p.ratingCount} />
          </h2>
          <p className="text-sm text-text-muted">
            <a href={telLink(p.phone)} className="text-primary hover:underline">
              {formatPhone(p.phone)}
            </a>{' '}
            · {formatDateIST(p.createdAt, locale)}
          </p>
        </div>
      </div>
      <p>{p.skills.map((s) => `${s.icon} ${cityName(s, locale)}`).join(', ')}</p>
      <p className="text-sm text-text-muted">
        {t('bookings.experience', { count: p.experienceYears })}
        <br />
        {p.addressLine}, {cityName({ nameEn: p.cityNameEn, nameHi: p.cityNameHi }, locale)}{' '}
        {p.pincode}
      </p>
      {p.about && <p>{p.about}</p>}
      {p.statusReason && <p className="text-sm text-danger">{p.statusReason}</p>}
      {error && <Notice kind="error">{error}</Notice>}
      {asking === 'skills' ? (
        <div className="flex flex-col gap-3">
          <SkillPicker all={cats.data ?? p.skills} value={skills} onChange={setSkills} />
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={busy || !skills.length}
              onClick={() =>
                void run(() =>
                  api.put(`/admin/services/providers/${p.id}/skills`, { categoryIds: skills }),
                ).then((ok) => {
                  if (!ok) return;
                  setAsking(null);
                  onChange();
                })
              }
            >
              {t('adminServices.saveSkills')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAsking(null)}>
              {t('common.back')}
            </Button>
          </div>
        </div>
      ) : asking ? (
        <ReasonForm
          label={t('adminShop.reason')}
          action={t(`adminShop.do_${asking}`)}
          busy={busy}
          onCancel={() => setAsking(null)}
          onSubmit={(reason) => decide({ status: asking, reason })}
        />
      ) : (
        <>
          {p.status !== 'approved' && (
            <label className="flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                className="size-5"
                checked={idChecked}
                onChange={(e) => setIdChecked(e.target.checked)}
              />
              {t('adminServices.idChecked')}
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            {p.photoId && !p.photoChecked && p.status === 'approved' && (
              <Button size="sm" disabled={busy} onClick={() => photo(true)}>
                {t('workerPhoto.matches')}
              </Button>
            )}
            {p.photoId && (
              <Button size="sm" variant="outline" disabled={busy} onClick={() => photo(false)}>
                {t('workerPhoto.refuse')}
              </Button>
            )}
            {p.status !== 'approved' && (
              <Button
                size="sm"
                disabled={busy || !idChecked}
                onClick={() =>
                  decide({
                    status: 'approved',
                    idChecked: true,
                    ...(p.photoId ? { photoId: p.photoId } : {}),
                  })
                }
              >
                {t('adminShop.do_approved')}
              </Button>
            )}
            {p.status === 'pending' && (
              <Button size="sm" variant="outline" onClick={() => setAsking('rejected')}>
                {t('adminShop.do_rejected')}
              </Button>
            )}
            {p.status === 'approved' && (
              <Button size="sm" variant="outline" onClick={() => setAsking('suspended')}>
                {t('adminShop.do_suspended')}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setAsking('skills')}>
              {t('adminServices.editSkills')}
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}

export default function AdminProviders() {
  const { t } = useI18n();
  const [status, setStatus] = useState<VendorStatus | 'photo'>(
    useSearchParams().get('photo') ? 'photo' : 'pending',
  );
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`${status}-${q}-${page}`, (a) =>
    a.get<Paged<ProviderView>>('/admin/services/providers', {
      query: { ...(status === 'photo' ? { photo: 1 } : { status }), q: q || undefined, page },
    }),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {([...STATUSES, 'photo'] as const).map((s) => (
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
            {s === 'photo' ? t('workerPhoto.toCheck') : t(`adminShop.vendor_${s}`)}
          </Button>
        ))}
        <Input
          type="search"
          className="min-h-9 max-w-xs"
          aria-label={t('common.search')}
          placeholder={t('common.search')}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
        />
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {data && !data.total && <p className="text-text-muted">{t('admin.noResults')}</p>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {data?.items.map((p) => (
          <ProviderCard key={`${p.id}-${p.status}`} p={p} onChange={() => void reload()} />
        ))}
      </div>
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
