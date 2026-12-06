import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useI18n } from '@/i18n';
import { LanguageToggle } from '@/language-toggle';
import { useTheme } from '@/theme';

const icon = (glyph: string) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.6 }}>{glyph}</Text>;
  };

export default function TabsLayout() {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.text,
        headerRight: () => <LanguageToggle />,
        tabBarStyle: { backgroundColor: c.surface, borderTopColor: c.border },
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textMuted,
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: t('nav.home'), headerTitle: t('app.name'), tabBarIcon: icon('🏠') }}
      />
      <Tabs.Screen name="account" options={{ title: t('nav.account'), tabBarIcon: icon('👤') }} />
    </Tabs>
  );
}
