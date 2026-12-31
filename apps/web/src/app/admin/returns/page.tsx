'use client';

import type { Paged, ReturnJob } from '@nextzen/shared';
import { useState } from 'react';
import { GroupTabs } from '@/components/group-tabs';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Pager } from '@/components/shop/pager';
import { ReasonForm } from '@/components/shop/reason-form';
import { ReturnCard } from '@/components/shop/return-bits';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { useAction, useLoad } from '@/lib/use-load';

type Move = 'approved' | 'rejected' | 'completed';
const NEXT: Partial<Record<ReturnJob['status'], Move[]>> = {
  requested: ['approved', 'rejected', 'completed'],
  approved: ['completed', 'rejected'],
  rejected: ['approved'],
};
const LABEL = {
  approved: 'adminOffers.allow',
  rejected: 'returns.refuse',
  completed: 'adminOffers.markDone',
} as const;

function Row({ r, onChange }: { r: ReturnJob; onChange: () => void }) {
  const { t } = useI18n();
  const { api, permissions } = useSession();
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState<Move | null>(null);
  const next = permissions.includes('orders.manage.all') ? NEXT[r.status] : undefined;
  return (
    <ReturnCard r={r}>
      {error && <Notice kind="error">{error}</Notice>}
      {asking ? (
        <ReasonForm
          label={t('adminShop.reason')}
          action={t(LABEL[asking])}
          busy={busy}
          onCancel={() => setAsking(null)}
          onSubmit={(reason) =>
            void run(() =>
              api.post(`/admin/shop/returns/${r.id}/status`, { status: asking, reason }),
            ).then((ok) => {
              if (!ok) return;
              setAsking(null);
              onChange();
            })
          }
        />
      ) : (
        next && (
          <div className="flex flex-wrap gap-2">
            {next.map((s) => (
              <Button key={s} size="sm" variant="outline" onClick={() => setAsking(s)}>
                {t(LABEL[s])}
              </Button>
            ))}
          </div>
        )
      )}
    </ReturnCard>
  );
}

export default function AdminReturns() {
  const { t } = useI18n();
  const [group, setGroup] = useState<'open' | 'done' | 'all'>('open');
  const [page, setPage] = useState(1);
  const { data, error, reload } = useLoad(`${group}-${page}`, (a) =>
    a.get<Paged<ReturnJob>>('/admin/shop/returns', { query: { group, page } }),
  );
  return (
    <div className="flex flex-col gap-4">
      <GroupTabs
        options={[
          ['open', t('vendor.group_open')],
          ['done', t('vendor.group_done')],
          ['all', t('shop.all')],
        ]}
        value={group}
        onChange={(g) => {
          setGroup(g);
          setPage(1);
        }}
      />
      {error && <Notice kind="error">{error}</Notice>}
      {data && !data.total && <p className="text-text-muted">{t('returns.none')}</p>}
      <div className="grid items-start gap-3 lg:grid-cols-2">
        {data?.items.map((r) => (
          <Row key={r.id} r={r} onChange={() => void reload()} />
        ))}
      </div>
      {data && <Pager {...data} onPage={setPage} />}
    </div>
  );
}
