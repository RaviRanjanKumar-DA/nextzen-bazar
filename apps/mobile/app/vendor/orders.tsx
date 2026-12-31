import {
  formatDateTimeIST,
  formatINR,
  VENDOR_NEXT,
  type OrderView,
  type Paged,
  type VendorOrderUpdate,
} from '@nextzen/shared';
import { useState } from 'react';
import { View } from 'react-native';
import {
  CallButton,
  Choice,
  Empty,
  Line,
  NeedLogin,
  Notice,
  ReasonForm,
  Row,
  StatusChip,
} from '@/bits';
import { useI18n } from '@/i18n';
import { formatPhone } from '@/lib/format';
import { PagedList } from '@/lists';
import { useAction, useEvery, usePages } from '@/load';
import { CodeForm } from '@/partner';
import { useSession } from '@/session';
import { useTheme } from '@/theme';
import { Button, Card, Txt } from '@/ui';

export default function VendorOrders() {
  return (
    <NeedLogin>
      <List />
    </NeedLogin>
  );
}

function List() {
  const { t } = useI18n();
  const [group, setGroup] = useState<'open' | 'done'>('open');
  const pages = usePages<OrderView, Paged<OrderView>>(
    `vendor-orders-${group}`,
    (a, page) => a.get('/vendor/orders', { query: { group, page, pageSize: 20 } }),
    { fresh: true },
  );
  // New orders appear by themselves, unless someone has scrolled on to older ones.
  const first = (pages.items?.length ?? 0) <= 20;
  useEvery(group === 'open' && first ? 20_000 : null, pages.reload);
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
      empty={<Empty icon="📭" title={t('vendor.noOrders')} text={t('vendor.noOrdersText')} />}
      render={(o) => <OrderCard o={o} onChange={pages.reload} />}
    />
  );
}

function OrderCard({ o, onChange }: { o: OrderView; onChange: () => unknown }) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [rejecting, setRejecting] = useState(false);
  const next = VENDOR_NEXT[o.status];
  const step = next.find((s) => s !== 'rejected');
  const move = (b: VendorOrderUpdate) =>
    void run(() => api.post(`/vendor/orders/${o.id}/status`, b)).then((ok) => ok && onChange());
  return (
    <Card style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <View>
          <Txt size="lg" weight="700">
            {o.number}
          </Txt>
          <Txt size="sm" muted>
            {formatDateTimeIST(o.createdAt, locale)}
          </Txt>
        </View>
        <StatusChip of="orders" status={o.status} />
      </Row>
      {o.items.map((i) => (
        <Line
          key={i.id}
          label={`${i.qty} × ${i.name} (${i.variantLabel})`}
          value={formatINR(i.pricePaise * i.qty)}
        />
      ))}
      <Txt weight="700">
        {t(o.paymentMethod === 'online' ? 'pay.dontCollect' : 'vendor.collect', {
          amount: formatINR(o.totalPaise),
        })}
      </Txt>
      <Txt size="sm" muted>
        {t('vendor.commission', { amount: formatINR(o.commissionPaise ?? 0) })}
      </Txt>
      {o.discountPaise > 0 && (
        <Txt size="sm" weight="600" color={c.success}>
          {t('payouts.couponLine', { amount: formatINR(o.discountPaise) })}
        </Txt>
      )}
      <Txt weight="600">
        {o.ship.name} · {formatPhone(o.ship.phone)}
      </Txt>
      {o.ship.address && (
        <Txt muted>
          {o.ship.address} {o.ship.pincode}
        </Txt>
      )}
      {o.note && <Txt weight="600">“{o.note}”</Txt>}
      {o.statusReason && <Txt color={c.danger}>{o.statusReason}</Txt>}
      <Notice kind="error">{error}</Notice>
      {next.length > 0 && !rejecting && (
        <View style={{ gap: 8 }}>
          {step === 'delivered' ? (
            <CodeForm
              label={t('vendor.askCode')}
              action={t('vendor.do_delivered')}
              busy={busy}
              onCode={(code) => move({ status: 'delivered', code })}
            />
          ) : (
            (step === 'accepted' || step === 'packed' || step === 'out_for_delivery') && (
              <Button
                title={t(`vendor.do_${step}`)}
                busy={busy}
                onPress={() => move({ status: step })}
              />
            )
          )}
          <CallButton phone={o.ship.phone} title={t('vendor.callCustomer')} />
          {next.includes('rejected') && (
            <Button
              variant="link"
              title={t('vendor.do_rejected')}
              onPress={() => setRejecting(true)}
            />
          )}
        </View>
      )}
      {rejecting && (
        <ReasonForm
          label={t('vendor.rejectWhy')}
          action={t('vendor.do_rejected')}
          busy={busy}
          onCancel={() => setRejecting(false)}
          onSubmit={(reason) => move({ status: 'rejected', reason })}
        />
      )}
    </Card>
  );
}
