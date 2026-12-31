'use client';

import {
  formatDateTimeIST,
  formatINR,
  OPEN_RETURN,
  RETURN_REASONS,
  type OrderView,
  type ReturnReason,
  type ReturnRequestInput,
} from '@nextzen/shared';
import { useState, type FormEvent } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { ReturnChip } from '@/components/shop/return-bits';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { controlClass, Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Notice } from '@/components/ui/notice';
import { useAction } from '@/lib/use-load';

/** Returns of a delivered order: ask for one, follow it, and the code for the shop. */
export function OrderReturns({ o, onChange }: { o: OrderView; onChange: (o: OrderView) => void }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState(false);
  const online = o.paymentMethod === 'online';
  const left = o.items.some((i) => i.returnedQty < i.qty);
  const inTime = !!o.returnUntil && new Date(o.returnUntil) > new Date();
  const canAsk = left && inTime && !o.returns.some((r) => OPEN_RETURN.includes(r.status));
  if (!canAsk && !o.returns.length) return null;
  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-bold">{t('returns.title')}</h2>
      {o.returns.map((r) => (
        <div key={r.id} className="flex flex-col gap-2 border-b border-border pb-4 last:border-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-text-muted">
              {r.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}
            </span>
            <ReturnChip status={r.status} />
          </div>
          {r.status === 'requested' && <p>{t('returns.requestedText')}</p>}
          {r.status === 'approved' && (
            <p>
              {t(online ? 'pay.returnApproved' : 'returns.approvedText', {
                amount: formatINR(r.refundPaise),
              })}
            </p>
          )}
          {r.statusReason && <p className="text-text-muted">{r.statusReason}</p>}
          {r.status === 'rejected' && <p>{t('returns.rejectedText')}</p>}
          {(r.status === 'requested' || r.status === 'completed') && (
            <p className="font-semibold">
              {r.status === 'completed'
                ? `${t('returns.refunded')}: ${formatINR(r.refundPaise)}`
                : t('returns.youGet', { amount: formatINR(r.refundPaise) })}
            </p>
          )}
          {r.returnCode && (
            <div className="flex items-center justify-between gap-4 rounded-md bg-surface-alt p-3">
              <p>
                <span className="font-bold">{t('returns.code')}</span>
                <span className="block text-sm text-text-muted">
                  {t(online ? 'pay.returnCodeText' : 'returns.codeText', {
                    amount: formatINR(r.refundPaise),
                  })}
                </span>
              </p>
              <span data-testid="return-code" className="text-3xl font-extrabold tracking-widest">
                {r.returnCode}
              </span>
            </div>
          )}
          {OPEN_RETURN.includes(r.status) && (
            <Button
              size="sm"
              variant="ghost"
              className="self-start"
              disabled={busy}
              onClick={() =>
                void run(async () =>
                  onChange(await api.post<OrderView>(`/orders/${o.id}/returns/${r.id}/cancel`, {})),
                )
              }
            >
              {t('returns.cancel')}
            </Button>
          )}
        </div>
      ))}
      {error && <Notice kind="error">{error}</Notice>}
      {canAsk && !asking && (
        <div className="flex flex-col items-start gap-2">
          <p className="text-sm text-text-muted">
            {t('returns.until', { date: formatDateTimeIST(o.returnUntil!, locale) })}
          </p>
          <Button variant="outline" onClick={() => setAsking(true)}>
            {t('returns.ask')}
          </Button>
        </div>
      )}
      {canAsk && asking && (
        <ReturnForm
          o={o}
          onCancel={() => setAsking(false)}
          onDone={(next) => {
            setAsking(false);
            onChange(next);
          }}
        />
      )}
    </Card>
  );
}

function ReturnForm({
  o,
  onDone,
  onCancel,
}: {
  o: OrderView;
  onDone: (o: OrderView) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [reason, setReason] = useState<ReturnReason>('damaged');
  const [note, setNote] = useState('');
  const [qty, setQty] = useState<Record<string, number>>({});
  const items = o.items.filter((i) => i.returnedQty < i.qty);
  const blocked = (i: (typeof items)[number]) => reason === 'changed_mind' && !i.canChangeMind;
  const chosen = items.filter((i) => qty[i.id] && !blocked(i));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body: ReturnRequestInput = {
      reason,
      note,
      items: chosen.map((i) => ({ itemId: i.id, qty: qty[i.id]! })),
    };
    void run(async () => onDone(await api.post<OrderView>(`/orders/${o.id}/returns`, body)));
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label={t('returns.why')}>
        <select
          className={controlClass}
          value={reason}
          onChange={(e) => setReason(e.target.value as ReturnReason)}
        >
          {RETURN_REASONS.map((r) => (
            <option key={r} value={r}>
              {t(`returns.${r}`)}
            </option>
          ))}
        </select>
      </Field>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">{t('returns.choose')}</legend>
        {items.map((i) => (
          <div key={i.id} className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-5 shrink-0"
                disabled={blocked(i)}
                checked={!!qty[i.id] && !blocked(i)}
                onChange={(e) =>
                  setQty({ ...qty, [i.id]: e.target.checked ? i.qty - i.returnedQty : 0 })
                }
              />
              <span>
                {i.name} ({i.variantLabel})
                {blocked(i) && (
                  <span className="block text-sm text-text-muted">{t('returns.foodHint')}</span>
                )}
              </span>
            </label>
            {i.qty - i.returnedQty > 1 && !!qty[i.id] && !blocked(i) && (
              <select
                aria-label={i.name}
                className="min-h-9 rounded-md border border-border bg-surface px-2"
                value={qty[i.id]}
                onChange={(e) => setQty({ ...qty, [i.id]: Number(e.target.value) })}
              >
                {Array.from({ length: i.qty - i.returnedQty }, (_, n) => (
                  <option key={n} value={n + 1}>
                    {n + 1}
                  </option>
                ))}
              </select>
            )}
          </div>
        ))}
      </fieldset>
      <Field label={t('returns.note')}>
        <Input maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="flex gap-2">
        <Button disabled={busy || !chosen.length}>{t('returns.send')}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('common.back')}
        </Button>
      </div>
    </form>
  );
}
