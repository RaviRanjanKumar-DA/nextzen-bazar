import {
  formatDateTimeIST,
  formatINR,
  OPEN_RETURN,
  RETURN_REASONS,
  type OrderView,
  type ReturnReason,
  type ReturnRequestInput,
} from '@nextzen/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { Check, Choice, CodeCard, Notice, Row, StatusChip } from './bits';
import { useI18n } from './i18n';
import { useAction } from './load';
import { useSession } from './session';
import { Stepper } from './shop';
import { Button, Card, Field, Txt } from './ui';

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
    <Card style={{ gap: 12 }}>
      <Txt size="lg" weight="700">
        {t('returns.title')}
      </Txt>
      {o.returns.map((r) => {
        const amount = formatINR(r.refundPaise);
        return (
          <View key={r.id} style={{ gap: 6 }}>
            <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <Txt size="sm" muted style={{ flexShrink: 1 }}>
                {r.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}
              </Txt>
              <StatusChip of="returns" status={r.status} />
            </Row>
            {r.status === 'requested' && <Txt>{t('returns.requestedText')}</Txt>}
            {r.status === 'approved' && (
              <Txt>{t(online ? 'pay.returnApproved' : 'returns.approvedText', { amount })}</Txt>
            )}
            {r.statusReason && <Txt muted>{r.statusReason}</Txt>}
            {r.status === 'rejected' && <Txt>{t('returns.rejectedText')}</Txt>}
            {r.status === 'requested' && <Txt weight="600">{t('returns.youGet', { amount })}</Txt>}
            {r.status === 'completed' && (
              <Txt weight="600">
                {t('returns.refunded')}: {amount}
              </Txt>
            )}
            {r.returnCode && (
              <CodeCard
                title={t('returns.code')}
                text={t(online ? 'pay.returnCodeText' : 'returns.codeText', { amount })}
                code={r.returnCode}
              />
            )}
            {OPEN_RETURN.includes(r.status) && (
              <Button
                small
                variant="link"
                style={{ alignSelf: 'flex-start' }}
                title={t('returns.cancel')}
                busy={busy}
                onPress={() =>
                  void run(async () =>
                    onChange(
                      await api.post<OrderView>(`/orders/${o.id}/returns/${r.id}/cancel`, {}),
                    ),
                  )
                }
              />
            )}
          </View>
        );
      })}
      <Notice kind="error">{error}</Notice>
      {canAsk && !asking && (
        <>
          <Txt size="sm" muted>
            {t('returns.until', { date: formatDateTimeIST(o.returnUntil!, locale) })}
          </Txt>
          <Button variant="outline" title={t('returns.ask')} onPress={() => setAsking(true)} />
        </>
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
  const send = () => {
    const body: ReturnRequestInput = {
      reason,
      note,
      items: chosen.map((i) => ({ itemId: i.id, qty: qty[i.id]! })),
    };
    void run(async () => onDone(await api.post<OrderView>(`/orders/${o.id}/returns`, body)));
  };
  return (
    <View style={{ gap: 12 }}>
      <Choice
        label={t('returns.why')}
        options={RETURN_REASONS.map((r) => ({ value: r, label: t(`returns.${r}`) }))}
        value={reason}
        onChange={setReason}
      />
      <Txt weight="600">{t('returns.choose')}</Txt>
      {items.map((i) => {
        const max = i.qty - i.returnedQty;
        const on = !!qty[i.id] && !blocked(i);
        return (
          <View key={i.id} style={{ gap: 6 }}>
            <Check
              on={on}
              disabled={blocked(i)}
              onPress={() => setQty({ ...qty, [i.id]: on ? 0 : max })}
            >
              <Txt>
                {i.name} ({i.variantLabel})
              </Txt>
              {blocked(i) && (
                <Txt size="sm" muted>
                  {t('returns.foodHint')}
                </Txt>
              )}
            </Check>
            {on && max > 1 && (
              <View style={{ width: 120 }}>
                <Stepper
                  qty={qty[i.id]!}
                  max={max}
                  name={i.name}
                  onChange={(n) => setQty({ ...qty, [i.id]: n })}
                />
              </View>
            )}
          </View>
        );
      })}
      <Field label={t('returns.note')} maxLength={300} value={note} onChangeText={setNote} />
      <Notice kind="error">{error}</Notice>
      <Row>
        <Button title={t('returns.send')} busy={busy} disabled={!chosen.length} onPress={send} />
        <Button variant="link" title={t('common.back')} onPress={onCancel} />
      </Row>
    </View>
  );
}
