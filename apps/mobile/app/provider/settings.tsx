import type { ProviderView } from '@nextzen/shared';
import { Redirect } from 'expo-router';
import { LoadedScreen, NeedLogin } from '@/bits';
import { useLoad } from '@/load';
import { FaceCard, ProviderForm } from '@/provider-form';
import { Screen } from '@/ui';

export default function ProviderSettings() {
  const load = useLoad('provider', (a) => a.get<{ provider: ProviderView | null }>('/provider'));
  const update = (provider: ProviderView) => load.setData({ provider });
  return (
    <NeedLogin>
      <LoadedScreen load={load}>
        {({ provider: p }) =>
          p ? (
            <Screen>
              <FaceCard provider={p} onSaved={update} />
              <ProviderForm provider={p} onSaved={update} />
            </Screen>
          ) : (
            <Redirect href="/provider" />
          )
        }
      </LoadedScreen>
    </NeedLogin>
  );
}
