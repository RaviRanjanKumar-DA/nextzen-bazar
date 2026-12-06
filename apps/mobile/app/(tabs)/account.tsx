import type { Me } from '@nextzen/shared';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, View } from 'react-native';
import { SUPPORT_PHONE } from '@nextzen/shared';
import { useI18n } from '@/i18n';
import { formatPhone } from '@/lib/format';
import { useSession } from '@/session';
import { useTheme } from '@/theme';
import { Button, Card, Screen, Txt } from '@/ui';

export default function Account() {
  const { t } = useI18n();
  const { c } = useTheme();
  const { status, api, logout } = useSession();
  const [me, setMe] = useState<Me | null>(null);

  useEffect(() => {
    if (status !== 'in') return setMe(null);
    api.auth
      .me()
      .then(setMe)
      .catch(() => setMe(null));
  }, [status, api]);

  const rows: [string, string | null | undefined][] = [
    [t('account.name'), me?.name],
    [t('account.phone'), me?.phone && formatPhone(me.phone)],
    [t('account.email'), me?.email],
    [t('account.roles'), me?.roles.join(', ')],
  ];

  return (
    <Screen>
      <Card>
        <Txt size="xl" weight="700">
          {t('account.title')}
        </Txt>
        {status === 'loading' || (status === 'in' && !me) ? (
          <ActivityIndicator color={c.primary} />
        ) : status === 'out' ? (
          <>
            <Txt muted>{t('auth.loginTitle')}</Txt>
            <Button title={t('auth.login')} onPress={() => router.push('/login')} />
          </>
        ) : (
          <>
            {rows.map(([k, v]) => (
              <View
                key={k}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  paddingVertical: 8,
                  borderBottomWidth: 1,
                  borderBottomColor: c.border,
                }}
              >
                <Txt muted>{k}</Txt>
                <Txt weight="600">{v || t('account.notSet')}</Txt>
              </View>
            ))}
            <Button title={t('auth.logout')} variant="outline" onPress={() => void logout()} />
          </>
        )}
      </Card>
      <Button
        title={t('support.callUs', { phone: SUPPORT_PHONE })}
        variant="link"
        onPress={() => void Linking.openURL(`tel:+91${SUPPORT_PHONE}`)}
      />
      <Txt size="xs" muted>
        {t('support.rights', { year: new Date().getFullYear(), owner: t('app.name') })}
      </Txt>
    </Screen>
  );
}
