import { formatINR, type VendorStats, type VendorView } from '@nextzen/shared';
import { type Href, router } from 'expo-router';
import { Pressable } from 'react-native';
import { Empty, LoadedScreen, NeedLogin, Notice, Row } from '@/bits';
import { useI18n } from '@/i18n';
import { useAction, useEvery, useLoad } from '@/load';
import { OpenSwitch, StateCard, Tiles } from '@/partner';
import { useSession } from '@/session';
import { ShopForm } from '@/shop-form';
import { useTheme } from '@/theme';
import { Button, Card, Screen, Txt, type Refresh } from '@/ui';

type Mine = { vendor: VendorView | null };

/** The application form, the waiting screen or the dashboard, depending on the shop's state. */
export default function Vendor() {
  const { t } = useI18n();
  const load = useLoad('vendor', (a) => a.get<Mine>('/vendor'));
  const update = (vendor: VendorView) => load.setData({ vendor });
  return (
    <NeedLogin>
      <LoadedScreen load={load}>
        {({ vendor: v }) =>
          v?.status === 'approved' ? (
            <Dashboard v={v} update={update} pull={load.pull} />
          ) : (
            <Screen pull={load.pull}>
              <Txt size="xl" weight="700">
                {v ? v.shopName : t('sell.title')}
              </Txt>
              {!v && <Txt muted>{t('sell.intro')}</Txt>}
              {v && (
                <StateCard
                  status={v.status}
                  title={t(`vendor.${v.status}`)}
                  text={v.statusReason ?? t(`vendor.${v.status}Text`)}
                />
              )}
              {v?.status !== 'suspended' && <ShopForm vendor={v} onSaved={update} />}
              {!v && (
                <Txt size="sm" muted>
                  {t('sell.rules')}
                </Txt>
              )}
            </Screen>
          )
        }
      </LoadedScreen>
    </NeedLogin>
  );
}

function Dashboard({
  v,
  update,
  pull,
}: {
  v: VendorView;
  update: (v: VendorView) => void;
  pull: Refresh;
}) {
  const { t } = useI18n();
  const { c } = useTheme();
  const { api } = useSession();
  const act = useAction();
  const stats = useLoad('vendor-stats', (a) => a.get<VendorStats>('/vendor/stats'));
  useEvery(20_000, stats.reload);
  const s = stats.data;
  const go = (to: Href) => () => router.push(to);
  return (
    <Screen
      pull={{
        refreshing: pull.refreshing,
        refresh: () => {
          pull.refresh();
          void stats.reload();
        },
      }}
    >
      <Txt size="xl" weight="700">
        {v.shopName}
      </Txt>
      <OpenSwitch
        on={v.isOpen}
        text={t(v.isOpen ? 'vendor.open' : 'vendor.closed')}
        action={t(v.isOpen ? 'vendor.closeShop' : 'vendor.openShop')}
        busy={act.busy}
        onPress={() =>
          void act.run(async () => {
            const r = await api.put<Mine>('/vendor/open', { isOpen: !v.isOpen });
            if (r.vendor) update(r.vendor);
          })
        }
      />
      <Notice kind="error">{act.error ?? stats.error}</Notice>
      {s && s.toAccept > 0 && (
        <Button
          variant="accent"
          title={`🔔 ${t('vendor.toAccept')}: ${s.toAccept}`}
          onPress={go('/vendor/orders')}
        />
      )}
      {s && !s.products && (
        <Empty icon="📦" title={t('vendor.firstProduct')} text={t('vendor.firstProductText')}>
          <Button title={t('vendor.addProduct')} onPress={go('/vendor/products/new')} />
        </Empty>
      )}
      {s && (
        <Tiles
          items={[
            { label: t('vendor.toAccept'), value: s.toAccept, onPress: go('/vendor/orders') },
            { label: t('vendor.inProgress'), value: s.inProgress, onPress: go('/vendor/orders') },
            { label: t('vendor.deliveredToday'), value: s.deliveredToday },
            { label: t('vendor.salesToday'), value: formatINR(s.salesTodayPaise) },
            { label: t('vendor.sales30'), value: formatINR(s.sales30dPaise) },
            { label: t('vendor.commission30'), value: formatINR(s.commission30dPaise) },
          ]}
        />
      )}
      <Row style={{ flexWrap: 'wrap' }}>
        <Button variant="outline" title={t('vendor.orders')} onPress={go('/vendor/orders')} />
        <Button variant="outline" title={t('vendor.products')} onPress={go('/vendor/products')} />
        <Button variant="outline" title={t('returns.title')} onPress={go('/vendor/returns')} />
        <Button variant="outline" title={t('payouts.title')} onPress={go('/vendor/account')} />
        <Button variant="outline" title={t('vendor.settings')} onPress={go('/vendor/settings')} />
      </Row>
      {!!s?.lowStock.length && (
        <Card>
          <Txt weight="700">{t('vendor.lowStock')}</Txt>
          {s.lowStock.map((p) => (
            <Pressable
              key={`${p.id}-${p.label}`}
              accessibilityRole="link"
              onPress={go(`/vendor/products/${p.id}`)}
              style={{ paddingVertical: 6 }}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <Txt style={{ flex: 1 }}>
                  {p.name} ({p.label})
                </Txt>
                <Txt weight="700" color={p.stock ? c.warning : c.danger}>
                  {p.stock ? t('shop.onlyLeft', { count: p.stock }) : t('shop.outOfStock')}
                </Txt>
              </Row>
            </Pressable>
          ))}
        </Card>
      )}
    </Screen>
  );
}
