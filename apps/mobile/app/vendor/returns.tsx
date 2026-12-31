import {
  formatDateTimeIST,
  formatINR,
  type Paged,
  type ReturnJob,
  type VendorReturnUpdate,
} from '@nextzen/shared';
import { useState } from 'react';
import { View } from 'react-native';
import {
  CallButton,
  Check,
  Choice,
  Empty,
  NeedLogin,
  Notice,
  ReasonForm,
  Row,
  StatusChip,
} from '@/bits';
import { useI18n } from '@/i18n';
import { PagedList } from '@/lists';
import { useAction, usePages } from '@/load';
import { CodeForm } from '@/partner';
import { useSession } from '@/session';
import { useTheme } from '@/theme';
import { Button, Card, Txt } from '@/ui';

export default function VendorReturns() {
  return (
    <NeedLogin>
      <List />
    </NeedLogin>
  );
}

function List() {
  const { t } = useI18n();
  const [group, setGroup] = useState<'open' | 'done'>('open');
  const pages = usePages<ReturnJob, Paged<ReturnJob>>(
    `vendor-returns-${group}`,
    (a, page) => a.get('/vendor/returns', { query: { group, page } }),
    { fresh: true },
  );
  return (
    <PagedList
      pages={pages}
      header={
        <Choice
          options={(['open', 'done'] as const).map((g) => ({
            value: g,
            label: t(`vendor.group_${g}`),
          }))}
          value={group}
          onChange={setGroup}
        />
      }
      empty={<Empty icon="↩️" title={t('returns.none')} text={t('returns.noneText')} />}
      render={(r) => <Job r={r} onChange={pages.reload} />}
    />
  );
}

function Job({ r, onChange }: { r: ReturnJob; onChange: () => unknown }) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [refusing, setRefusing] = useState(false);
  const [restock, setRestock] = useState(false);
  const move = (u: VendorReturnUpdate) =>
    void run(() => api.post(`/vendor/returns/${r.id}/status`, u)).then((ok) => ok && onChange());
  return (
    <Card style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <View>
          <Txt size="lg" weight="700">
            {r.orderNumber}
          </Txt>
          <Txt size="sm" muted>
            {formatDateTimeIST(r.createdAt, locale)}
          </Txt>
        </View>
        <StatusChip of="returns" status={r.status} />
      </Row>
      {r.items.map((i) => (
        <Txt key={`${i.name} ${i.variantLabel}`}>
          {i.qty} × {i.name} ({i.variantLabel})
        </Txt>
      ))}
      <Txt weight="600">
        {t(`returns.${r.reason}`)}
        {r.note ? ` · “${r.note}”` : ''}
      </Txt>
      <Txt weight="700">
        {t(r.paidOnline ? 'pay.returnTaken' : 'returns.payBack', {
          amount: formatINR(r.refundPaise),
        })}
      </Txt>
      <Txt muted>{[r.customer.name, r.customer.address].filter(Boolean).join(', ')}</Txt>
      {r.customer.address !== '' && (
        <CallButton phone={r.customer.phone} title={t('vendor.callCustomer')} />
      )}
      {r.statusReason && <Txt color={c.danger}>{r.statusReason}</Txt>}
      <Notice kind="error">{error}</Notice>
      {r.status === 'requested' && !refusing && (
        <Row>
          <Button
            title={t('returns.accept')}
            busy={busy}
            onPress={() => move({ status: 'approved' })}
          />
          <Button variant="link" title={t('returns.refuse')} onPress={() => setRefusing(true)} />
        </Row>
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
        <CodeForm
          label={t('returns.askCode')}
          action={t('returns.finish')}
          busy={busy}
          onCode={(code) => move({ status: 'completed', code, restock })}
        >
          <Txt size="sm" muted>
            {t(r.paidOnline ? 'pay.returnHow' : 'returns.how')}
          </Txt>
          <Check on={restock} onPress={() => setRestock(!restock)}>
            <Txt>{t('returns.restock')}</Txt>
          </Check>
        </CodeForm>
      )}
    </Card>
  );
}
