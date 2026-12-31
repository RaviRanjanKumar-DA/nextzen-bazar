'use client';

import {
  ApiError,
  createApiClient,
  createMemoryTokenStore,
  type ApiClient,
  type AuthUser,
  type TwoFactorChallenge,
} from '@nextzen/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { BrowserSession } from '@/lib/auth-utils';
import { forgetPush } from '@/lib/push';
import { useI18n } from './i18n-provider';

type Status = 'loading' | 'in' | 'out';
type Session = {
  status: Status;
  user: AuthUser | null;
  /** Live permissions from /auth/me (used to show admin menus; the API enforces them). */
  permissions: string[];
  api: ApiClient;
  /** Returns a challenge instead of logging in when the account has 2-step on. */
  loginWithOtp: (phone: string, code: string) => Promise<LoginStep>;
  loginWithGoogle: (idToken: string) => Promise<LoginStep>;
  loginWithPassword: (phone: string, password: string) => Promise<LoginStep>;
  verifyTwoFactor: (challengeToken: string, code: string) => Promise<LoginStep>;
  /** Re-reads the user after a profile change. */
  reloadUser: () => Promise<void>;
  logout: () => Promise<void>;
};
type LoginStep = BrowserSession | TwoFactorChallenge;
const Ctx = createContext<Session | null>(null);

/** Calls our own /api/session/* routes, which keep the refresh token in an httpOnly cookie. */
async function sessionCall<T = BrowserSession>(action: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/session/${action}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch((e: unknown) => {
    throw new ApiError(0, 'NETWORK_ERROR', 'No internet connection', String(e));
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string; details?: unknown; requestId?: string };
  };
  if (!res.ok) {
    const e = data.error;
    throw new ApiError(
      res.status,
      e?.code ?? `HTTP_${res.status}`,
      e?.message ?? res.statusText,
      e?.details,
      e?.requestId,
    );
  }
  return data as T;
}

/** Serialises refreshes across tabs, so two tabs never send the same (rotating) refresh token. */
async function withRefreshLock(fn: () => Promise<boolean>): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.locks) return fn();
  const r: unknown = await navigator.locks.request('nz-session-refresh', fn); // resolves to fn's result
  return r === true;
}

export function SessionProvider({
  hasSession,
  children,
}: {
  hasSession: boolean; // server saw the refresh cookie
  children: ReactNode;
}) {
  const { locale } = useI18n();
  const localeRef = useRef(locale);
  localeRef.current = locale;
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<Status>(hasSession ? 'loading' : 'out');
  const [permissions, setPermissions] = useState<string[]>([]);

  const tokens = useMemo(() => createMemoryTokenStore(), []);
  const accept = useCallback(
    (s: BrowserSession) => {
      tokens.setTokens({ ...s, refreshToken: '', refreshTokenExpiresAt: '' });
      setUser(s.user);
      setStatus('in');
      return s;
    },
    [tokens],
  );
  const acceptStep = useCallback(
    (s: LoginStep): LoginStep => ('twoFactorRequired' in s ? s : accept(s)),
    [accept],
  );
  const refresh = useCallback(
    () =>
      withRefreshLock(async () => {
        try {
          accept(await sessionCall('refresh'));
          return true;
        } catch {
          return false;
        }
      }),
    [accept],
  );

  const api = useMemo(
    () =>
      createApiClient({
        baseUrl: `${process.env.NEXT_PUBLIC_API_URL}/v1`,
        tokens,
        locale: () => localeRef.current,
        refreshSession: refresh,
        onSessionExpired: () => {
          setUser(null);
          setStatus('out');
        },
      }),
    [tokens, refresh],
  );

  // On page load the access token is gone (memory only) — get a new one from the cookie.
  const started = useRef(false);
  useEffect(() => {
    if (!hasSession || started.current) return;
    started.current = true;
    void refresh().then((ok) => {
      if (!ok) {
        tokens.clear();
        setStatus('out');
      }
    });
  }, [hasSession, refresh, tokens]);

  useEffect(() => {
    if (status !== 'in') return setPermissions([]);
    api.auth
      .me()
      .then((me) => setPermissions(me.permissions))
      .catch(() => setPermissions([]));
  }, [status, user, api]);

  const value = useMemo<Session>(
    () => ({
      status,
      user,
      permissions,
      api,
      loginWithOtp: async (phone, code) =>
        acceptStep(await sessionCall<LoginStep>('otp-verify', { phone, code })),
      loginWithGoogle: async (idToken) =>
        acceptStep(await sessionCall<LoginStep>('google', { idToken })),
      loginWithPassword: async (phone, password) =>
        acceptStep(await sessionCall<LoginStep>('password', { phone, password })),
      verifyTwoFactor: async (challengeToken, code) =>
        acceptStep(await sessionCall<LoginStep>('2fa-verify', { challengeToken, code })),
      reloadUser: async () => {
        const me = await api.auth.me();
        setUser(me);
        setPermissions(me.permissions);
      },
      logout: async () => {
        await forgetPush(api); // the next person here must not get these alerts
        await fetch('/api/session/logout', { method: 'POST' }).catch(() => undefined);
        tokens.clear();
        setUser(null);
        setStatus('out');
      },
    }),
    [status, user, permissions, api, accept, acceptStep, tokens],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
