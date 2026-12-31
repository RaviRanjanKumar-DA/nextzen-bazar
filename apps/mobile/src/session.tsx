import {
  createApiClient,
  isTwoFactorChallenge,
  type ApiClient,
  type AuthUser,
  type LoginResult,
} from '@nextzen/shared';
import Constants from 'expo-constants';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Platform } from 'react-native';
import { resolveApiUrl } from './lib/api-url';
import { createDeviceTokenStore } from './lib/token-store';
import { useI18n } from './i18n';

export const API_URL = resolveApiUrl(
  process.env.EXPO_PUBLIC_API_URL,
  Constants.expoConfig?.hostUri,
  Platform.OS,
);

type Status = 'loading' | 'in' | 'out';
type Session = {
  status: Status;
  user: AuthUser | null;
  api: ApiClient;
  /** Loads the name, roles and so on again (after a change, or when the start was offline). */
  reloadUser: () => Promise<void>;
  /** Returns a challenge instead of logging in when the account has 2-step on. */
  loginWithOtp: (phone: string, code: string) => Promise<LoginResult>;
  loginWithGoogle: (idToken: string) => Promise<LoginResult>;
  verifyTwoFactor: (challengeToken: string, code: string) => Promise<LoginResult>;
  logout: () => Promise<void>;
};
const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { locale } = useI18n();
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);

  const tokens = useMemo(() => createDeviceTokenStore(), []);
  const api = useMemo(
    () =>
      createApiClient({
        baseUrl: `${API_URL}/v1`,
        tokens,
        locale: () => localeRef.current,
        onSessionExpired: () => {
          setUser(null);
          setStatus('out');
        },
      }),
    [tokens],
  );

  // App start: a saved refresh token → /auth/me (the client refreshes the access token on 401).
  useEffect(() => {
    let alive = true;
    void (async () => {
      if (!(await tokens.getRefreshToken())) return alive && setStatus('out');
      try {
        const me = await api.auth.me();
        if (alive) {
          setUser(me);
          setStatus('in');
        }
      } catch {
        // Offline is not logged out: the pages say so and load once the connection is back.
        if (alive) setStatus((await tokens.getRefreshToken()) ? 'in' : 'out');
      }
    })();
    return () => {
      alive = false;
    };
  }, [api, tokens]);

  const value = useMemo<Session>(() => {
    const accept = (r: LoginResult) => {
      if (isTwoFactorChallenge(r)) return r;
      setUser(r.user);
      setStatus('in');
      return r;
    };
    return {
      status,
      user,
      api,
      reloadUser: async () => setUser(await api.auth.me()),
      loginWithOtp: async (phone, code) => accept(await api.auth.verifyOtp(phone, code)),
      loginWithGoogle: async (idToken) => accept(await api.auth.google(idToken)),
      verifyTwoFactor: async (token, code) => accept(await api.auth.verifyTwoFactor(token, code)),
      logout: async () => {
        await api.auth.logout().catch(() => undefined);
        setUser(null);
        setStatus('out');
      },
    };
  }, [status, user, api]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
