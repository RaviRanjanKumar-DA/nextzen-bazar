/**
 * Where the app finds the API.
 * 1. EXPO_PUBLIC_API_URL if set (staging / production builds).
 * 2. In development on a phone: the computer running the Expo dev server (same Wi-Fi), port 4050.
 * 3. Android emulator → 10.0.2.2 (the host machine); web / iOS simulator → localhost.
 */
export function resolveApiUrl(
  envUrl: string | undefined,
  hostUri: string | undefined,
  platform: string,
): string {
  if (envUrl) return envUrl.replace(/\/+$/, '');
  if (platform === 'web') return 'http://localhost:4050';
  const host = hostUri?.split(':')[0];
  if (host && host !== 'localhost' && host !== '127.0.0.1') return `http://${host}:4050`;
  return platform === 'android' ? 'http://10.0.2.2:4050' : 'http://localhost:4050';
}
