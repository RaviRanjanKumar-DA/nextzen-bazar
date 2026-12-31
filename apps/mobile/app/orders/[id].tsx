import {
  canCustomerCancel,
  formatDateTimeIST,
  formatINR,
  OPEN_ORDER,
  OPEN_RETURN,
  ORDER_FLOW,
  type OrderView,
} from '@nextzen/shared';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  CallButton,
  CodeCard,
  Line,
  LoadedScreen,
  NeedLogin,
  Notice,
  openUrl,
  Photo,
  RateForm,
  ReasonForm,
  Row,
  StatusChip,
  Steps,
} from '@/bits';
import { useI18n } from '@/i18n';
import { formatPhone } from '@/lib/format';
import { useAction, useEvery, useLoad } from '@/load';
import { OrderReturns } from '@/order-returns';
import { useSession } from '@/session';
import { SITE_URL } from '@/site';
import { useTheme } from '@/theme';
import { Button, Card, Screen, Txt, type Refresh } from '@/ui';

export default function Order() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useLoad(id, (a) => a.get<OrderView>(`/orders/${encodeURIComponent(id)}`));
  const o = load.data;
  // Live status while something can still happen by itself.
  const open =
    !!o &&
    (o.status === 'payment_pending' ||
      OPEN_ORDER.includes(o.status) ||
      o.refunds.some((r) => r.status === 'pending') ||
      o.returns.some((r) => OPEN_RETURN.includes(r.status)));
  useEvery(open ? 20_000 : null, load.reload);
  return (
    <NeedLogin>
      <LoadedScreen load={load}>
        {(d) => <Details o={d} setData={load.setData} pull={load.pull} />}
      </LoadedScreen>
    </NeedLogin>
  );
}

function Details({
  o,
  setData,
  pull,
}: {
  o: OrderView;
  setData: (o: OrderView) => void;
  pull: Refresh;
}) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { api } = useSession();
  const { fresh } = useLocalSearchParams<{ fresh?: string }>();
  const act = useAction();
  const [cancelling, setCancelling] = useState(false);
  const at = (ORDER_FLOW as readonly string[]).indexOf(o.status);
  return (
    <Screen pull={pull}>
      <Stack.Screen options={{ title: o.number }} />
      {fresh && <Notice kind="ok">{t('orders.thanks')}</Notice>}
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <View>
          <Txt size="xl" weight="700">
            {o.number}
          </Txt>
          <Txt muted>{formatDateTimeIST(o.createdAt, locale)}</Txt>
        </View>
        <StatusChip of="orders" status={o.status} />
      </Row>

      {o.deliveryCode && (
        <CodeCard title={t('orders.code')} text={t('orders.codeText')} code={o.deliveryCode} />
      )}
      {o.status === 'payment_pending' ? (
        <Card>
          <Txt size="lg" weight="700">
            {t('pay.waiting')}
          </Txt>
          <Txt muted>{t('mobile.payOnSite')}</Txt>
          <Button
            title={t('mobile.openSite')}
            onPress={() => openUrl(`${SITE_URL}/orders/${o.id}`)}
          />
        </Card>
      ) : at >= 0 ? (
        <Steps
          at={at}
          steps={ORDER_FLOW.map((k) => ({
            key: k,
            label: t(`orders.${k}`),
            time: o.events.find((e) => e.status === k)?.createdAt,
          }))}
        />
      ) : (
        <Card>
          <Txt weight="600">
            {o.statusReason === 'not_paid'
              ? t('pay.notPaid')
              : o.refunds.length
                ? t(o.status === 'rejected' ? 'pay.rejectedText' : 'pay.cancelledText')
                : t(o.status === 'rejected' ? 'orders.rejectedText' : 'orders.cancelledText')}
          </Txt>
          {o.statusReason && o.statusReason !== 'not_paid' && <Txt muted>{o.statusReason}</Txt>}
        </Card>
      )}

      <Card style={{ gap: 12 }}>
        <Pressable
          accessibilityRole="link"
          onPress={() => router.push(`/shop/store/${o.shopSlug}`)}
        >
          <Txt size="lg" weight="700">
            {o.shopName}
          </Txt>
        </Pressable>
        {o.items.map((i) => (
          <View key={i.id} style={{ gap: 6 }}>
            <Pressable
              accessibilityRole="link"
              disabled={!i.productSlug}
              onPress={() => router.push(`/shop/p/${i.productSlug}`)}
              style={{ flexDirection: 'row', gap: 12 }}
            >
              <Photo id={i.imageId} icon="🛍️" size={56} />
              <View style={{ flex: 1 }}>
                <Txt weight="600">{i.name}</Txt>
                <Txt size="sm" muted>
                  {i.variantLabel} · {i.qty} × {formatINR(i.pricePaise)}
                </Txt>
              </View>
              <Txt weight="600">{formatINR(i.pricePaise * i.qty)}</Txt>
            </Pressable>
            {o.status === 'delivered' &&
              (i.rating ? (
                <Txt size="sm" color={c.success}>
                  {t('orders.youRated', { rating: i.rating })}
                </Txt>
              ) : (
                <RateForm
                  label={t('orders.rate')}
                  onSend={async (r) =>
                    setData(await api.post<OrderView>(`/orders/${o.id}/items/${i.id}/review`, r))
                  }
                />
              ))}
          </View>
        ))}
        <View style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10, gap: 4 }}>
          <Line
            label={t('cart.delivery')}
            value={o.deliveryPaise ? formatINR(o.deliveryPaise) : t('cart.free')}
          />
          {o.discountPaise > 0 && (
            <Line
              label={t('coupon.discount', { code: o.couponCode ?? '' })}
              value={`− ${formatINR(o.discountPaise)}`}
              color={c.success}
            />
          )}
          <Line bold label={t('cart.total')} value={formatINR(o.totalPaise)} />
          {o.refundedPaise > 0 && (
            <Line label={t('returns.refunded')} value={formatINR(o.refundedPaise)} />
          )}
          <Txt size="sm" muted>
            {t(o.paymentMethod === 'online' ? 'pay.online' : 'checkout.cod')} ·{' '}
            {t(`orders.pay_${o.paymentStatus}`)}
          </Txt>
          {o.refunds.map((r) => (
            <Txt key={r.createdAt} size="sm" weight="600">
              {t(`pay.refund_${r.status}`, {
                amount: formatINR(r.amountPaise),
                date: formatDateTimeIST(r.doneAt ?? r.createdAt, locale),
              })}
            </Txt>
          ))}
        </View>
      </Card>

      <OrderReturns o={o} onChange={setData} />

      <Card>
        <Txt weight="700">{t('checkout.deliverTo')}</Txt>
        <Txt>
          {o.ship.name}, {formatPhone(o.ship.phone)}
        </Txt>
        <Txt muted>
          {o.ship.address} {o.ship.pincode}
        </Txt>
        {o.note && <Txt muted>“{o.note}”</Txt>}
      </Card>

      <Notice kind="error">{act.error}</Notice>
      {o.shopPhone && <CallButton phone={o.shopPhone} title={t('orders.callShop')} />}
      {canCustomerCancel(o.status) &&
        (cancelling ? (
          <ReasonForm
            label={t('orders.cancelWhy')}
            action={t('orders.cancel')}
            busy={act.busy}
            onCancel={() => setCancelling(false)}
            onSubmit={(reason) =>
              void act.run(async () =>
                setData(await api.post<OrderView>(`/orders/${o.id}/cancel`, { reason })),
              )
            }
          />
        ) : (
          <Button variant="link" title={t('orders.cancel')} onPress={() => setCancelling(true)} />
        ))}
    </Screen>
  );
}
