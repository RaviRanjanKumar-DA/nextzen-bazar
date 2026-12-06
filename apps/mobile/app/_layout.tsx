import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nProvider, useI18n } from '@/i18n';
import { MaintenanceGate } from '@/maintenance-gate';
import { SessionProvider } from '@/session';
import { useTheme } from '@/theme';

function ThemedStack() {
  const { c } = useTheme();
  const { t } = useI18n();
  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: c.surface },
          headerTintColor: c.text,
          contentStyle: { backgroundColor: c.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ presentation: 'modal', title: t('auth.login') }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SessionProvider>
          <MaintenanceGate>
            <ThemedStack />
          </MaintenanceGate>
        </SessionProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
