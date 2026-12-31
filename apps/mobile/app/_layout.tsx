import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CartProvider } from '@/cart';
import { I18nProvider, useI18n } from '@/i18n';
import { MaintenanceGate } from '@/maintenance-gate';
import { SessionProvider } from '@/session';
import { SiteProvider } from '@/site';
import { useTheme } from '@/theme';

/** A page opened from a link gets a way back to the start page. */
export const unstable_settings = { initialRouteName: '(tabs)' };

/**
 * The pages have the same addresses as on the website, so an alert or a shared link
 * (/orders/…, /shop/p/…) opens the right page in both.
 */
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
          title: '',
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ presentation: 'modal', title: t('auth.login') }} />
        <Stack.Screen name="checkout" options={{ title: t('checkout.title') }} />
        <Stack.Screen name="orders/index" options={{ title: t('nav.orders') }} />
        <Stack.Screen name="bookings/index" options={{ title: t('bookings.title') }} />
        <Stack.Screen name="services/[slug]/book" options={{ title: t('book.title') }} />
        <Stack.Screen name="account/addresses" options={{ title: t('address.title') }} />
        <Stack.Screen name="alerts" options={{ title: t('alerts.title') }} />
        <Stack.Screen name="city/[city]/index" options={{ title: t('directory.title') }} />
        <Stack.Screen name="vendor/index" options={{ title: t('vendor.myShop') }} />
        <Stack.Screen name="vendor/orders" options={{ title: t('vendor.orders') }} />
        <Stack.Screen name="vendor/returns" options={{ title: t('returns.title') }} />
        <Stack.Screen name="vendor/products/index" options={{ title: t('vendor.products') }} />
        <Stack.Screen name="vendor/account" options={{ title: t('payouts.title') }} />
        <Stack.Screen name="vendor/settings" options={{ title: t('vendor.settings') }} />
        <Stack.Screen name="provider/index" options={{ title: t('provider.title') }} />
        <Stack.Screen name="provider/jobs" options={{ title: t('provider.jobs') }} />
        <Stack.Screen name="provider/account" options={{ title: t('payouts.title') }} />
        <Stack.Screen name="provider/settings" options={{ title: t('provider.settings') }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nProvider>
        <SessionProvider>
          <SiteProvider>
            <CartProvider>
              <MaintenanceGate>
                <ThemedStack />
              </MaintenanceGate>
            </CartProvider>
          </SiteProvider>
        </SessionProvider>
      </I18nProvider>
    </SafeAreaProvider>
  );
}
