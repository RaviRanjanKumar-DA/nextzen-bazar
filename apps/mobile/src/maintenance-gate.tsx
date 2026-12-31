import { isStaff, SUPPORT_PHONE, telLink } from '@nextzen/shared';
import type { ReactNode } from 'react';
import { Linking, Text, View } from 'react-native';
import { useI18n } from './i18n';
import { formatPhone } from './lib/format';
import { useSession } from './session';
import { useSite } from './site';
import { useTheme } from './theme';
import { Button, Card, Txt } from './ui';

/** During maintenance, customers see the admin's message; staff use the app as usual. */
export function MaintenanceGate({ children }: { children: ReactNode }) {
  const { t, locale } = useI18n();
  const { c } = useTheme();
  const { user } = useSession();
  const { site, refresh } = useSite();
  const m = site?.maintenance;
  if (!m?.enabled || isStaff(user?.roles ?? [])) return children;
  const phone = `+91${SUPPORT_PHONE}`;
  return (
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: c.bg }}>
      <Card style={{ gap: 16, alignItems: 'center' }}>
        <Text style={{ fontSize: 48 }} accessibilityElementsHidden>
          🛠️
        </Text>
        <Txt size="xl" weight="700">
          {t('maint.title')}
        </Txt>
        <Text style={{ color: c.textMuted, fontSize: 16, lineHeight: 24, textAlign: 'center' }}>
          {m.message[locale]}
        </Text>
        <Button title={t('maint.retry')} variant="outline" onPress={() => void refresh()} />
        <Button
          title={t('maint.callUs', { phone: formatPhone(phone) })}
          variant="link"
          onPress={() => void Linking.openURL(telLink(phone))}
        />
      </Card>
    </View>
  );
}
