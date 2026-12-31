import { formatDateTimeIST, type AlertView, type Paged } from '@nextzen/shared';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Empty, LinkCard, NeedLogin, openUrl } from '@/bits';
import { useI18n } from '@/i18n';
import { inApp } from '@/lib/paths';
import { PagedList } from '@/lists';
import { usePages } from '@/load';
import { useSession } from '@/session';
import { SITE_URL } from '@/site';
import { useTheme } from '@/theme';
import { Txt } from '@/ui';

export default function Alerts() {
  return (
    <NeedLogin>
      <List />
    </NeedLogin>
  );
}

function List() {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { api } = useSession();
  const pages = usePages<AlertView, Paged<AlertView>>(
    'alerts',
    (a, page) => a.get('/alerts', { query: { page } }),
    { fresh: true },
  );
  // Seen now; the list on screen keeps showing which ones were new.
  const hasNew = !!pages.items?.some((a) => a.isNew);
  useEffect(() => {
    if (hasNew) void api.post('/alerts/read', {}).catch(() => undefined);
  }, [hasNew, api]);
  return (
    <PagedList
      pages={pages}
      empty={<Empty icon="🔔" title={t('alerts.none')} text={t('alerts.noneText')} />}
      render={(a) => (
        <LinkCard
          onPress={() =>
            inApp(a.path) ? router.push(a.path as '/orders') : openUrl(SITE_URL + a.path)
          }
        >
          <Txt weight={a.isNew ? '700' : '400'} color={a.isNew ? c.primary : undefined}>
            {t(`alerts.${a.event}`, a.vars)}
          </Txt>
          <Txt size="sm" muted>
            {formatDateTimeIST(a.createdAt, locale)}
          </Txt>
        </LinkCard>
      )}
    />
  );
}
