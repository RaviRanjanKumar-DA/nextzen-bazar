import type { TokenStore } from '@nextzen/shared';
import { deleteItem, getItem, setItem } from './storage';

const KEY = 'nz_refresh_token';

/** Access token in memory only; refresh token in SecureStore so the user stays logged in. */
export function createDeviceTokenStore(): TokenStore {
  let access: string | null = null;
  let refresh: string | null | undefined; // undefined = not read from storage yet
  return {
    getAccessToken: () => access,
    getRefreshToken: async () => {
      if (refresh === undefined) refresh = await getItem(KEY);
      return refresh;
    },
    setTokens: async (t) => {
      access = t.accessToken;
      refresh = t.refreshToken;
      await setItem(KEY, t.refreshToken);
    },
    clear: async () => {
      access = null;
      refresh = null;
      await deleteItem(KEY);
    },
  };
}
