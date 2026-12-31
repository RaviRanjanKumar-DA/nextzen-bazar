import type { Locale } from '@nextzen/i18n';
import type { ApiClient } from '@nextzen/shared';

/** iphone: needs the home screen first. none: this browser cannot do it. */
export type PushState = 'on' | 'off' | 'blocked' | 'iphone' | 'none';
const OFF = 'nz_alerts_off'; // switched off by hand on this browser

const can = () =>
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  'PushManager' in window &&
  'Notification' in window;

const current = async () =>
  (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription() ?? null;

export async function pushState(): Promise<PushState> {
  if (!can()) return /iPhone|iPad/.test(navigator.userAgent) ? 'iphone' : 'none';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && (await current()) ? 'on' : 'off';
}

const keyBytes = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function subscribe(api: ApiClient, locale: Locale): Promise<void> {
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  const { key } = await api.get<{ key: string }>('/alerts/push/key');
  const options = { userVisibleOnly: true, applicationServerKey: keyBytes(key) };
  const sub = await reg.pushManager.subscribe(options).catch(async (e: unknown) => {
    // Made with an older key of ours: start again.
    const old = await reg.pushManager.getSubscription();
    if (!old) throw e;
    await old.unsubscribe();
    return reg.pushManager.subscribe(options);
  });
  const { endpoint, keys } = sub.toJSON();
  await api.post('/alerts/push', { endpoint, keys, locale });
}

/** Asks the person, so call it only from a tap. */
export async function turnOnPush(api: ApiClient, locale: Locale): Promise<void> {
  if ((await Notification.requestPermission()) !== 'granted') return;
  localStorage.removeItem(OFF);
  await subscribe(api, locale);
}

/** After a login or a language change: tells the server who uses this browser now. */
export async function syncPush(api: ApiClient, locale: Locale): Promise<void> {
  if (!can() || Notification.permission !== 'granted' || localStorage.getItem(OFF)) return;
  await subscribe(api, locale);
}

export async function turnOffPush(api: ApiClient): Promise<void> {
  localStorage.setItem(OFF, '1');
  await forgetPush(api);
}

/** Never fails: logging out must always work. */
export async function forgetPush(api: ApiClient): Promise<void> {
  if (!can()) return;
  try {
    const sub = await current();
    if (!sub) return;
    await sub.unsubscribe();
    await api.post('/alerts/push/remove', { endpoint: sub.endpoint });
  } catch {
    // The address is dead anyway, and the server checks the login before each alert.
  }
}
