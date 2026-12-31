'use client';

import {
  canCustomerCancel,
  formatDateTimeIST,
  formatINR,
  OPEN_ORDER,
  OPEN_RETURN,
  ORDER_FLOW,
  telLink,
  type OrderView,
} from '@nextzen/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AlertSwitch } from '@/components/alerts/alert-switch';
import { useI18n } from '@/components/i18n-provider';
import { RateForm } from '@/components/rate-form';
import { useSession } from '@/components/session-provider';
import { ProductImage, StatusChip } from '@/components/shop/bits';
import { ReasonForm } from '@/components/shop/reason-form';
import { Steps } from '@/components/steps';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { useAction, useLoad, useLoggedIn } from '@/lib/use-load';
import { cn } from '@/lib/utils';
import { OrderReturns } from './order-returns';
import { PayCard } from './pay-card';

const REFRESH_MS = 20_000;

export function OrderDetail({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  useLoggedIn();
  const { data: o, setData, error, reload } = useLoad(id, (a) => a.get<OrderView>(`/orders/${id}`));
  const act = useAction();
  const [cancelling, setCancelling] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [payNow, setPayNow] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    setFresh(q.has('new'));
    if (!q.has('pay')) return;
    setPayNow(true);
    // Only once: going back or reloading must not open the payment window again.
    history.replaceState(null, '', location.pathname);
  }, []);

  // Live status while the order is on its way (paused in a background tab).
  const open =
    !!o &&
    (o.status === 'payment_pending' ||
      OPEN_ORDER.includes(o.status) ||
      o.refunds.some((r) => r.status === 'pending') ||
      o.returns.some((r) => OPEN_RETURN.includes(r.status)));
  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => !document.hidden && void reload(), REFRESH_MS);
    return () => clearInterval(timer);
  }, [open, reload]);

  if (!o)
    return (
      <div className="mx-auto max-w-3xl px-4 py-6">
        {error ? <Notice kind="error">{error}</Notice> : <p>{t('common.loading')}</p>}
      </div>
    );
  const at = (ORDER_FLOW as readonly string[]).indexOf(o.status);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-6">
      <Link href="/orders" className={cn(buttonVariants({ variant: 'link' }), 'self-start')}>
        ← {t('nav.orders')}
      </Link>
      {fresh && (
        <>
          <Notice kind="ok">{t('orders.thanks')}</Notice>
          <AlertSwitch onlyWhenOff />
        </>
      )}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{o.number}</h1>
          <p className="text-text-muted">{formatDateTimeIST(o.createdAt, locale)}</p>
        </div>
        <StatusChip t={t} status={o.status} />
      </header>

      {o.status === 'payment_pending' ? (
        <PayCard
          o={o}
          auto={payNow}
          onPaid={(paid) => {
            setData(paid);
            setFresh(paid.status !== 'payment_pending');
          }}
        />
      ) : at >= 0 ? (
        <Card>
          <Steps
            at={at}
            steps={ORDER_FLOW.map((k) => ({
              key: k,
              label: t(`orders.${k}`),
              time: o.events.find((e) => e.status === k)?.createdAt,
            }))}
          />
        </Card>
      ) : (
        <Card>
          <p className="font-semibold">
            {o.statusReason === 'not_paid'
              ? t('pay.notPaid')
              : o.refunds.length
                ? t(o.status === 'rejected' ? 'pay.rejectedText' : 'pay.cancelledText')
                : t(o.status === 'rejected' ? 'orders.rejectedText' : 'orders.cancelledText')}
          </p>
          {o.statusReason && o.statusReason !== 'not_paid' && (
            <p className="text-text-muted">{o.statusReason}</p>
          )}
        </Card>
      )}

      {o.deliveryCode && (
        <Card className="flex items-center justify-between gap-4 bg-surface-alt">
          <p>
            <span className="font-bold">{t('orders.code')}</span>
            <span className="block text-sm text-text-muted">{t('orders.codeText')}</span>
          </p>
          <span className="text-3xl font-extrabold tracking-widest">{o.deliveryCode}</span>
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <h2 className="font-bold">
          <Link href={`/shop/store/${o.shopSlug}`} className="hover:underline">
            {o.shopName}
          </Link>
        </h2>
        <ul className="divide-y divide-border">
          {o.items.map((i) => (
            <li key={i.id} className="flex gap-3 py-3">
              <ProductImage id={i.imageId} icon="🛍️" alt="" className="size-16 shrink-0" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex justify-between gap-3">
                  <span className="font-semibold">
                    {i.productSlug ? (
                      <Link href={`/shop/p/${i.productSlug}`} className="hover:underline">
                        {i.name}
                      </Link>
                    ) : (
                      i.name
                    )}
                  </span>
                  <span className="font-semibold">{formatINR(i.pricePaise * i.qty)}</span>
                </span>
                <span className="text-sm text-text-muted">
                  {i.variantLabel} · {i.qty} × {formatINR(i.pricePaise)}
                </span>
                {o.status === 'delivered' &&
                  (i.rating ? (
                    <span className="text-sm text-success">
                      {t('orders.youRated', { rating: i.rating })}
                    </span>
                  ) : (
                    <RateForm
                      label={t('orders.rate')}
                      onSend={async (r) =>
                        setData(
                          await api.post<OrderView>(`/orders/${o.id}/items/${i.id}/review`, r),
                        )
                      }
                    />
                  ))}
              </div>
            </li>
          ))}
        </ul>
        <dl className="flex flex-col gap-1 border-t border-border pt-3">
          <div className="flex justify-between">
            <dt>{t('cart.delivery')}</dt>
            <dd>{o.deliveryPaise ? formatINR(o.deliveryPaise) : t('cart.free')}</dd>
          </div>
          {o.discountPaise > 0 && (
            <div className="flex justify-between text-success">
              <dt>{t('coupon.discount', { code: o.couponCode ?? '' })}</dt>
              <dd>− {formatINR(o.discountPaise)}</dd>
            </div>
          )}
          <div className="flex justify-between text-lg font-bold">
            <dt>{t('cart.total')}</dt>
            <dd>{formatINR(o.totalPaise)}</dd>
          </div>
          {o.refundedPaise > 0 && (
            <div className="flex justify-between font-semibold">
              <dt>{t('returns.refunded')}</dt>
              <dd>{formatINR(o.refundedPaise)}</dd>
            </div>
          )}
          <p className="text-sm text-text-muted">
            {t(o.paymentMethod === 'online' ? 'pay.online' : 'checkout.cod')} ·{' '}
            {t(`orders.pay_${o.paymentStatus}`)}
          </p>
          {o.refunds.map((r) => (
            <p key={r.createdAt} className="text-sm font-semibold">
              {t(`pay.refund_${r.status}`, {
                amount: formatINR(r.amountPaise),
                date: formatDateTimeIST(r.doneAt ?? r.createdAt, locale),
              })}
            </p>
          ))}
        </dl>
      </Card>

      <OrderReturns o={o} onChange={setData} />

      <Card>
        <h2 className="mb-1 font-bold">{t('checkout.deliverTo')}</h2>
        <p>
          {o.ship.name}, {formatPhone(o.ship.phone)}
        </p>
        <p className="text-text-muted">
          {o.ship.address} {o.ship.pincode}
        </p>
        {o.note && <p className="mt-1 text-sm text-text-muted">“{o.note}”</p>}
      </Card>

      {act.error && <Notice kind="error">{act.error}</Notice>}
      <div className="flex flex-wrap gap-2">
        {o.shopPhone && (
          <a href={telLink(o.shopPhone)} className={buttonVariants({ variant: 'outline' })}>
            📞 {t('orders.callShop')}
          </a>
        )}
        {canCustomerCancel(o.status) && !cancelling && (
          <Button variant="ghost" onClick={() => setCancelling(true)}>
            {t('orders.cancel')}
          </Button>
        )}
      </div>
      {cancelling && canCustomerCancel(o.status) && (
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
      )}
    </div>
  );
}
