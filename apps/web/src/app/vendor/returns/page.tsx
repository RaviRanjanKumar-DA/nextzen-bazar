'use client';

import type { Paged, ReturnJob, VendorReturnUpdate } from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { GroupTabs } from '@/components/group-tabs';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { EmptyState } from '@/components/shop/bits';
import { Pager } from '@/components/shop/pager';
import { ReasonForm } from '@/components/shop/reason-form';
import { ReturnCard } from '@/components/shop/return-bits';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { useAction, useLoad } from '@/lib/use-load';

function Job({ r, onChange }: { r: ReturnJob; onChange: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [refusing, setRefusing] = useState(false);
  const [code, setCode] = useState('');
  const [restock, setRestock] = useState(false);
  const move = (u: VendorReturnUpdate) =>
    void run(() => api.post(`/vendor/returns/${r.id}/status`, u)).then((ok) => ok && onChange());
  return (
    <ReturnCard r={r}>
      {error && <Notice kind="error">{error}</Notice>}
      {r.status === 'requested' && !refusing && (
        <div className="flex gap-2">
          <Button disabled={busy} onClick={() => move({ status: 'approved' })}>
            {t('returns.accept')}
          </Button>
          <Button variant="ghost" onClick={() => setRefusing(true)}>
            {t('returns.refuse')}
          </Button>
        </div>
      )}
      {refusing && r.status === 'requested' && (
        <ReasonForm
          label={t('returns.refuseWhy')}
          action={t('returns.refuse')}
          busy={busy}
          onCancel={() => setRefusing(false)}
          onSubmit={(reason) => move({ status: 'rejected', reason })}
        />
      )}
      {r.status === 'approved' && (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            move({ status: 'completed', code, restock });
          }}
        >
          <p className="text-sm text-text-muted">
            {t(r.paidOnline ? 'pay.returnHow' : 'returns.how')}
          </p>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              className="size-5"
              checked={restock}
              onChange={(e) => setRestock(e.target.checked)}
            />
            {t('returns.restock')}
          </label>
          <div className="flex gap-2">
            <Input
              required
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              aria-label={t('returns.askCode')}
              placeholder={t('returns.askCode')}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            <Button disabled={busy} className="whitespace-nowrap">
              {t('returns.finish')}
            </Button>
          </div>
        </form>
      )}
    </ReturnCard>
  );
}

export default function VendorReturns() {
  const { t } = useI18n();
  const [group, setGroup] = useState<'open' | 'done'>('open');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`${group}-${page}`, (a) =>
    a.get<Paged<ReturnJob>>('/vendor/returns', { query: { group, page } }),
  );
  return (
    <div className="flex flex-col gap-4">
      <GroupTabs
        options={[
          ['open', t('vendor.group_open')],
          ['done', t('vendor.group_done')],
        ]}
        value={group}
        onChange={(g) => {
          setGroup(g);
          setPage(1);
        }}
      />
      {error && <Notice kind="error">{error}</Notice>}
      {!data && !error && <p>{t('common.loading')}</p>}
      {data && !data.total && (
        <EmptyState icon="↩️" title={t('returns.none')} text={t('returns.noneText')} />
      )}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        {data?.items.map((r) => (
          <Job key={r.id} r={r} onChange={() => void reload()} />
        ))}
      </div>
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
