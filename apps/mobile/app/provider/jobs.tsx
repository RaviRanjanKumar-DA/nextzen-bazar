import {
  cityName,
  formatINR,
  parseRupees,
  PROVIDER_NEXT,
  slotLabel,
  type BookingPage,
  type BookingView,
  type ProviderJobUpdate,
} from '@nextzen/shared';
import { useState } from 'react';
import { View } from 'react-native';
import {
  CallButton,
  Choice,
  Empty,
  NeedLogin,
  Notice,
  openUrl,
  ReasonForm,
  Row,
  StatusChip,
} from '@/bits';
import { BookingItems } from '@/booking-items';
import { useI18n } from '@/i18n';
import { formatPhone } from '@/lib/format';
import { PagedList } from '@/lists';
import { useAction, usePages } from '@/load';
import { CodeForm } from '@/partner';
import { useSession } from '@/session';
import { useTheme } from '@/theme';
import { Button, Card, Field, Txt } from '@/ui';

export default function ProviderJobs() {
  return (
    <NeedLogin>
      <List />
    </NeedLogin>
  );
}

function List() {
  const { t } = useI18n();
  const [group, setGroup] = useState<'open' | 'done'>('open');
  const pages = usePages<BookingView, BookingPage>(
    `provider-jobs-${group}`,
    (a, page) => a.get('/provider/jobs', { query: { group, page, pageSize: 20 } }),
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
      empty={<Empty icon="📭" title={t('provider.noJobs')} />}
      render={(b) => <JobCard b={b} onChange={pages.reload} />}
    />
  );
}

function JobCard({ b, onChange }: { b: BookingView; onChange: () => unknown }) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  const [asking, setAsking] = useState<'back' | 'extra' | null>(null);
  const next = PROVIDER_NEXT[b.status];
  const move = (u: ProviderJobUpdate) =>
    void run(() => api.post(`/provider/jobs/${b.id}/status`, u)).then((ok) => ok && onChange());
  const address = `${b.visit.address} ${b.visit.pincode}`;
  return (
    <Card style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Txt size="lg" weight="700">
          {b.category.icon} {cityName(b.category, locale)}
        </Txt>
        <StatusChip of="bookings" status={b.status} />
      </Row>
      <Txt weight="600">{slotLabel(b.slotStart, locale)}</Txt>
      <Txt size="sm" muted>
        {b.number}
      </Txt>
      <BookingItems b={b} />
      <Txt size="sm" muted>
        {t('vendor.commission', { amount: formatINR(b.commissionPaise ?? 0) })}
      </Txt>
      <Txt weight="600">
        {b.visit.name} · {formatPhone(b.visit.phone)}
      </Txt>
      {b.visit.address !== '' && (
        <Button
          small
          variant="outline"
          title={`📍 ${address}`}
          onPress={() =>
            openUrl(
              `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`,
            )
          }
        />
      )}
      {b.note && <Txt weight="600">“{b.note}”</Txt>}
      {b.statusReason && (
        <Txt color={c.danger}>
          {b.statusReason === 'no_worker' ? t('bookings.noWorker') : b.statusReason}
        </Txt>
      )}
      {b.rating && <Txt color={c.success}>{b.rating} ★</Txt>}
      <Notice kind="error">{error}</Notice>
      {next.includes('completed') && !asking && (
        <CodeForm
          label={t('provider.askCode')}
          action={t('provider.do_completed')}
          busy={busy}
          onCode={(code) => move({ status: 'completed', code })}
        />
      )}
      {next.length > 0 && !asking && (
        <View style={{ gap: 8 }}>
          {(['on_the_way', 'in_progress'] as const).map(
            (s) =>
              next.includes(s) && (
                <Button
                  key={s}
                  title={t(`provider.do_${s}`)}
                  busy={busy}
                  onPress={() => move({ status: s })}
                />
              ),
          )}
          <CallButton phone={b.visit.phone} title={t('vendor.callCustomer')} />
          {next.includes('completed') && (
            <Button
              variant="outline"
              title={t('provider.addExtra')}
              onPress={() => setAsking('extra')}
            />
          )}
          {next.includes('requested') && (
            <Button
              variant="link"
              title={t('provider.giveBack')}
              onPress={() => setAsking('back')}
            />
          )}
        </View>
      )}
      {asking === 'extra' && next.includes('completed') && (
        <ExtraForm
          b={b}
          onDone={() => {
            setAsking(null);
            void onChange();
          }}
        />
      )}
      {asking === 'back' && (
        <ReasonForm
          label={t('provider.giveBackWhy')}
          action={t('provider.giveBack')}
          busy={busy}
          onCancel={() => setAsking(null)}
          onSubmit={(reason) => move({ status: 'requested', reason })}
        />
      )}
    </Card>
  );
}

function ExtraForm({ b, onDone }: { b: BookingView; onDone: () => void }) {
  const { t } = useI18n();
  const { api } = useSession();
  const { busy, error, setError, run } = useAction();
  const [amount, setAmount] = useState(b.extraPaise ? String(b.extraPaise / 100) : '');
  const [note, setNote] = useState(b.extraNote ?? '');
  const save = () => {
    const extraPaise = parseRupees(amount || '0');
    if (extraPaise === null) return setError(t('vendor.badPrice'));
    void run(() => api.put(`/provider/jobs/${b.id}/extra`, { extraPaise, extraNote: note })).then(
      (ok) => ok && onDone(),
    );
  };
  return (
    <View style={{ gap: 10 }}>
      <Field
        label={t('provider.extraAmount')}
        keyboardType="decimal-pad"
        maxLength={9}
        value={amount}
        onChangeText={setAmount}
      />
      <Field label={t('provider.extraNote')} maxLength={200} value={note} onChangeText={setNote} />
      <Txt size="sm" muted>
        {t('provider.extraHint')}
      </Txt>
      <Notice kind="error">{error}</Notice>
      <Row>
        <Button title={t('provider.saveExtra')} busy={busy} onPress={save} />
        <Button variant="link" title={t('common.back')} onPress={onDone} />
      </Row>
    </View>
  );
}
