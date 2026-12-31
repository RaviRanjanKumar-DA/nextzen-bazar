import {
  cityName,
  duration,
  formatINR,
  slotLabel,
  type BookingView,
  type ProviderStats,
  type ProviderView,
} from '@nextzen/shared';
import { type Href, router } from 'expo-router';
import { Empty, LoadedScreen, NeedLogin, Notice, Row, Waiting } from '@/bits';
import { BookingItems } from '@/booking-items';
import { useI18n } from '@/i18n';
import { useAction, useEvery, useLoad } from '@/load';
import { OpenSwitch, StateCard, Tiles } from '@/partner';
import { FaceCard, ProviderForm } from '@/provider-form';
import { useSession } from '@/session';
import { Button, Card, Screen, Txt, type Refresh } from '@/ui';

type Mine = { provider: ProviderView | null };

/** The application form, the waiting screen or the new jobs, depending on the worker's state. */
export default function Provider() {
  const { t } = useI18n();
  const load = useLoad('provider', (a) => a.get<Mine>('/provider'));
  const update = (provider: ProviderView) => load.setData({ provider });
  return (
    <NeedLogin>
      <LoadedScreen load={load}>
        {({ provider: p }) =>
          p?.status === 'approved' ? (
            <NewJobs p={p} update={update} pull={load.pull} />
          ) : (
            <Screen pull={load.pull}>
              <Txt size="xl" weight="700">
                {p ? p.name : t('work.title')}
              </Txt>
              {!p && <Txt muted>{t('work.intro')}</Txt>}
              {p && (
                <StateCard
                  status={p.status}
                  title={t(`provider.${p.status}`)}
                  text={p.statusReason ?? t(`provider.${p.status}Text`)}
                />
              )}
              {p && p.status !== 'suspended' && <FaceCard provider={p} onSaved={update} />}
              {p?.status !== 'suspended' && <ProviderForm provider={p} onSaved={update} />}
            </Screen>
          )
        }
      </LoadedScreen>
    </NeedLogin>
  );
}

function NewJobs({
  p,
  update,
  pull,
}: {
  p: ProviderView;
  update: (p: ProviderView) => void;
  pull: Refresh;
}) {
  const { t } = useI18n();
  const { api } = useSession();
  const act = useAction();
  const stats = useLoad('provider-stats', (a) => a.get<ProviderStats>('/provider/stats'));
  const jobs = useLoad(`provider-new-${p.isOnline}`, (a) =>
    a.get<BookingView[]>('/provider/jobs/new'),
  );
  useEvery(15_000, jobs.reload);
  const s = stats.data;
  const go = (to: Href) => () => router.push(to);
  return (
    <Screen
      pull={{
        refreshing: pull.refreshing,
        refresh: () => {
          pull.refresh();
          void stats.reload();
          void jobs.reload();
        },
      }}
    >
      <Txt size="xl" weight="700">
        {p.name}
      </Txt>
      <OpenSwitch
        on={p.isOnline}
        text={t(p.isOnline ? 'provider.online' : 'provider.offline')}
        action={t(p.isOnline ? 'provider.goOffline' : 'provider.goOnline')}
        busy={act.busy}
        onPress={() =>
          void act.run(async () => {
            const r = await api.put<Mine>('/provider/online', { isOnline: !p.isOnline });
            if (r.provider) update(r.provider);
          })
        }
      />
      <Notice kind="error">{act.error}</Notice>
      <Row style={{ flexWrap: 'wrap' }}>
        <Button
          variant={s?.upcoming ? 'primary' : 'outline'}
          title={s?.upcoming ? `${t('provider.jobs')} (${s.upcoming})` : t('provider.jobs')}
          onPress={go('/provider/jobs')}
        />
        <Button variant="outline" title={t('payouts.title')} onPress={go('/provider/account')} />
        <Button
          variant="outline"
          title={t('provider.settings')}
          onPress={go('/provider/settings')}
        />
      </Row>
      <Txt size="lg" weight="700">
        {t('provider.home')}
      </Txt>
      {!jobs.data ? (
        <Waiting error={jobs.error} retry={jobs.reload} />
      ) : !jobs.data.length ? (
        <Empty
          icon="📭"
          title={t('provider.none')}
          text={t(p.isOnline ? 'provider.noneText' : 'provider.offlineText')}
        />
      ) : (
        jobs.data.map((b) => <NewJob key={b.id} b={b} onLost={jobs.reload} />)
      )}
      {s && (
        <Tiles
          items={[
            { label: t('provider.doneToday'), value: s.doneToday },
            { label: t('provider.earnedToday'), value: formatINR(s.earnedTodayPaise) },
            { label: t('provider.earned30'), value: formatINR(s.earned30dPaise) },
            { label: t('provider.commission30'), value: formatINR(s.commission30dPaise) },
          ]}
        />
      )}
    </Screen>
  );
}

function NewJob({ b, onLost }: { b: BookingView; onLost: () => unknown }) {
  const { t, locale } = useI18n();
  const { api } = useSession();
  const { busy, error, run } = useAction();
  return (
    <Card>
      <Txt size="lg" weight="700">
        {b.category.icon} {cityName(b.category, locale)}
      </Txt>
      <Txt weight="600">{slotLabel(b.slotStart, locale)}</Txt>
      <Txt size="sm" muted>
        {b.visit.name} · {t('provider.area', { pincode: b.visit.pincode })} ·{' '}
        {t('services.minutes', { time: duration(t, b.minutes) })}
      </Txt>
      <BookingItems b={b} />
      <Txt size="sm" muted>
        {t('vendor.commission', { amount: formatINR(b.commissionPaise ?? 0) })}
      </Txt>
      {b.note && <Txt weight="600">“{b.note}”</Txt>}
      <Notice kind="error">{error}</Notice>
      <Button
        title={t('provider.accept')}
        busy={busy}
        onPress={() =>
          void run(() => api.post(`/provider/jobs/${b.id}/accept`, {})).then((ok) => {
            if (ok) router.push('/provider/jobs');
            else setTimeout(() => void onLost(), 2500); // time to read why
          })
        }
      />
    </Card>
  );
}
