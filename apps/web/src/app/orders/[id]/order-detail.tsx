'use client';

import {
  canCustomerCancel,
  formatDateTimeIST,
  formatINR,
  OPEN_ORDER,
  ORDER_FLOW,
  telLink,
  type OrderItemView,
  type OrderView,
} from '@nextzen/shared';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { ProductImage, StatusChip } from '@/components/shop/bits';
import { ReasonForm } from '@/components/shop/reason-form';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { formatPhone } from '@/lib/auth-utils';
import { useAction, useLoad, useLoggedIn } from '@/lib/use-load';
import { cn } from '@/lib/utils';

const REFRESH_MS = 20_000;

function ReviewForm({
  order,
  item,
  onDone,
}: {
  order: string;
  item: OrderItemView;
  onDone: (o: OrderView) => void;
}) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(async () =>
      onDone(
        await api.post<OrderView>(`/orders/${order}/items/${item.id}/review`, { rating, comment }),
      ),
    );
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-2">
      <div role="radiogroup" aria-label={t('orders.rate')} className="flex items-center gap-1">
        <span className="text-sm text-text-muted">{t('orders.rate')}</span>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={t('shop.ratingOf', { rating: n })}
            onClick={() => setRating(n)}
            className={cn('px-1 text-2xl', n <= rating ? 'text-accent' : 'text-border')}
          >
            ★
          </button>
        ))}
      </div>
      {rating > 0 && (
        <div className="flex gap-2">
          <Input
            aria-label={t('orders.comment')}
            placeholder={t('orders.comment')}
            maxLength={1000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <Button disabled={busy}>{t('orders.send')}</Button>
        </div>
      )}
      {error && <Notice kind="error">{error}</Notice>}
    </form>
  );
}

export function OrderDetail({ id }: { id: string }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  useLoggedIn();
  const { data: o, setData, error, reload } = useLoad(id, (a) => a.get<OrderView>(`/orders/${id}`));
  const act = useAction();
  const [cancelling, setCancelling] = useState(false);
  const [fresh, setFresh] = useState(false);
  useEffect(() => setFresh(new URLSearchParams(location.search).has('new')), []);

  // Live status while the order is on its way (paused in a background tab).
  const open = !!o && OPEN_ORDER.includes(o.status);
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
      {fresh && <Notice kind="ok">{t('orders.thanks')}</Notice>}
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">{o.number}</h1>
          <p className="text-text-muted">{formatDateTimeIST(o.createdAt, locale)}</p>
        </div>
        <StatusChip t={t} status={o.status} />
      </header>

      {at >= 0 ? (
        <Card>
          <ol className="grid grid-cols-5 text-center text-xs sm:text-sm">
            {ORDER_FLOW.map((s, i) => {
              const e = o.events.find((x) => x.status === s);
              return (
                <li key={s} className="relative flex flex-col items-center gap-1">
                  {i > 0 && (
                    <span
                      aria-hidden
                      className={cn(
                        'absolute top-3 right-1/2 h-1 w-full',
                        i <= at ? 'bg-success' : 'bg-border',
                      )}
                    />
                  )}
                  <span
                    aria-hidden
                    className={cn(
                      'relative z-1 flex size-7 items-center justify-center rounded-full font-bold text-surface',
                      i <= at ? 'bg-success' : 'bg-border',
                    )}
                  >
                    {i <= at ? '✓' : ''}
                  </span>
                  <span className={i <= at ? 'font-semibold' : 'text-text-muted'}>
                    {t(`orders.${s}`)}
                  </span>
                  {e && (
                    <span className="text-text-muted">
                      {new Intl.DateTimeFormat('en-IN', {
                        timeZone: 'Asia/Kolkata',
                        hour: 'numeric',
                        minute: '2-digit',
                      }).format(new Date(e.createdAt))}
                    </span>
                  )}
                </li>
              );
            })}
          </ol>
        </Card>
      ) : (
        <Card>
          <p className="font-semibold">
            {t(o.status === 'rejected' ? 'orders.rejectedText' : 'orders.cancelledText')}
          </p>
          {o.statusReason && <p className="text-text-muted">{o.statusReason}</p>}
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
                    <ReviewForm order={o.id} item={i} onDone={setData} />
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
          <div className="flex justify-between text-lg font-bold">
            <dt>{t('cart.total')}</dt>
            <dd>{formatINR(o.totalPaise)}</dd>
          </div>
          <p className="text-sm text-text-muted">
            {t('checkout.cod')} · {t(`orders.pay_${o.paymentStatus}`)}
          </p>
        </dl>
      </Card>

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
