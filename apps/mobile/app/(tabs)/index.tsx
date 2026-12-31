import { MODULES, PILOT_MODULES, type ModuleKey } from '@nextzen/shared';
import { Image, Text, View } from 'react-native';
import logo from '../../assets/logo.png';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';
import { Card, Screen, Txt } from '@/ui';

const ICONS: Record<ModuleKey, string> = {
  shop: '🛍️',
  home_services: '🛠️',
  health: '🩺',
  property: '🏠',
  rental: '🛵',
  travel: '🚆',
  govt: '📄',
  garden: '🌿',
};

export default function Home() {
  const { t } = useI18n();
  const { c, radius, spacing } = useTheme();
  const city = t('home.launchCities');
  return (
    <Screen>
      <Image
        source={logo}
        accessibilityLabel={t('app.name')}
        style={{ width: '100%', height: 150, borderRadius: radius.xl }}
        resizeMode="cover"
      />
      <View
        style={{
          backgroundColor: c.primary,
          borderRadius: radius.xl,
          padding: spacing[5],
          gap: spacing[3],
        }}
      >
        <Text
          style={{
            alignSelf: 'flex-start',
            backgroundColor: c.accent,
            color: c.onAccent,
            fontWeight: '600',
            borderRadius: 999,
            paddingHorizontal: 10,
            paddingVertical: 3,
            overflow: 'hidden',
          }}
        >
          {t('home.comingSoon', { city })}
        </Text>
        <Txt size="2xl" weight="800" color={c.onPrimary}>
          {t('app.tagline')}
        </Txt>
      </View>

      <Txt size="xl" weight="700">
        {t('home.whatDoYouNeed')}
      </Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] }}>
        {MODULES.map((m) => {
          const pilot = PILOT_MODULES.includes(m);
          return (
            <Card key={m} style={{ width: '47.5%', opacity: pilot ? 1 : 0.7 }}>
              <Text style={{ fontSize: 28 }}>{ICONS[m]}</Text>
              <Txt weight="600">{t(`modules.${m}`)}</Txt>
              <Text
                style={{
                  alignSelf: 'flex-start',
                  fontSize: 12,
                  fontWeight: '600',
                  borderRadius: 999,
                  paddingHorizontal: 8,
                  paddingVertical: 2,
                  overflow: 'hidden',
                  backgroundColor: pilot ? c.accent : c.surfaceAlt,
                  color: pilot ? c.onAccent : c.textMuted,
                }}
              >
                {pilot ? t('home.comingSoon', { city }) : t('home.soon')}
              </Text>
            </Card>
          );
        })}
      </View>

      <Card style={{ backgroundColor: c.surfaceAlt, flexDirection: 'row', gap: spacing[3] }}>
        <Text style={{ fontSize: 28 }}>💬</Text>
        <View style={{ flex: 1 }}>
          <Txt weight="700">{t('home.assistantTitle')}</Txt>
          <Txt muted>{t('home.assistantText')}</Txt>
        </View>
      </Card>
    </Screen>
  );
}
