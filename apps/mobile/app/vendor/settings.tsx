import type { VendorView } from '@nextzen/shared';
import { Redirect, router } from 'expo-router';
import { LoadedScreen, NeedLogin } from '@/bits';
import { useI18n } from '@/i18n';
import { useLoad } from '@/load';
import { ShopForm } from '@/shop-form';
import { Button, Screen } from '@/ui';

export default function VendorSettings() {
  const { t } = useI18n();
  const load = useLoad('vendor', (a) => a.get<{ vendor: VendorView | null }>('/vendor'));
  return (
    <NeedLogin>
      <LoadedScreen load={load}>
        {({ vendor: v }) =>
          v ? (
            <Screen>
              <Button
                variant="outline"
                title={t('vendor.viewShop')}
                onPress={() => router.push(`/shop/store/${v.slug}`)}
              />
              <ShopForm vendor={v} onSaved={(vendor) => load.setData({ vendor })} />
            </Screen>
          ) : (
            <Redirect href="/vendor" />
          )
        }
      </LoadedScreen>
    </NeedLogin>
  );
}
