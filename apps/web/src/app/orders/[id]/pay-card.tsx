'use client';

import { formatINR, type OrderView, type PaymentStart } from '@nextzen/shared';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/components/i18n-provider';
import { useSession } from '@/components/session-provider';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Notice } from '@/components/ui/notice';
import { payOnline } from '@/lib/pay-online';
import { useAction } from '@/lib/use-load';

/** An order that waits for its online payment. `auto` opens the window right away. */
export function PayCard({
  o,
  auto,
  onPaid,
}: {
  o: OrderView;
  auto: boolean;
  onPaid: (o: OrderView) => void;
}) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [left, setLeft] = useState<number | null>(null);
  const [test, setTest] = useState<{ s: PaymentStart; answer: (yes: boolean) => void } | null>(
    null,
  );
  useEffect(() => {
    const tick = () =>
      setLeft(Math.max(0, Math.round((new Date(o.payBy!).getTime() - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [o.payBy]);

  const pay = () =>
    void run(async () => {
      const paid = await payOnline(
        api,
        o.id,
        (s) => new Promise((answer) => setTest({ s, answer })),
      ).finally(() => setTest(null));
      if (paid) onPaid(paid);
    });
  const opened = useRef(false);
  useEffect(() => {
    if (!auto || opened.current) return;
    opened.current = true;
    pay();
  });

  return (
    <Card className="flex flex-col items-start gap-3 border-primary">
      <h2 className="text-lg font-bold">{t('pay.waiting')}</h2>
      <p className="text-text-muted">{t('pay.waitingText')}</p>
      {left !== null && (
        <p className="font-semibold tabular-nums" role="timer">
          {t('pay.timeLeft', {
            time: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`,
          })}
        </p>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {test ? (
        <div className="flex w-full flex-col gap-3 rounded-md border border-dashed border-border bg-surface-alt p-3">
          <p className="font-semibold">
            {t('pay.testWindow', { amount: formatINR(test.s.amountPaise) })}
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => test.answer(true)}>
              {t('pay.testPay')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => test.answer(false)}>
              {t('common.back')}
            </Button>
          </div>
        </div>
      ) : (
        <Button size="lg" disabled={busy} onClick={pay}>
          {busy ? t('common.loading') : t('pay.now')}
        </Button>
      )}
    </Card>
  );
}
