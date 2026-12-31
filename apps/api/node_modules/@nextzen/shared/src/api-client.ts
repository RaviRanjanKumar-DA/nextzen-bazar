import type { LoginBy } from './whatsapp.js';
import {
  isTwoFactorChallenge,
  type AuthResult,
  type AuthTokens,
  type AuthUser,
  type LoginResult,
  type PasswordChange,
  type ProfileUpdate,
  type SessionInfo,
  type TwoFactorSetup,
} from './auth.js';

/** Error from the API in its standard shape, or a network failure (status 0). */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
  get isNetwork() {
    return this.status === 0;
  }
}

/** Where the app keeps tokens: memory (tests), SecureStore (mobile), memory + httpOnly cookie (web). */
export interface TokenStore {
  getAccessToken(): string | null | Promise<string | null>;
  getRefreshToken(): string | null | Promise<string | null>;
  setTokens(tokens: AuthTokens): void | Promise<void>;
  clear(): void | Promise<void>;
}

export function createMemoryTokenStore(): TokenStore {
  let access: string | null = null;
  let refresh: string | null = null;
  return {
    getAccessToken: () => access,
    getRefreshToken: () => refresh,
    setTokens: (t) => {
      access = t.accessToken;
      refresh = t.refreshToken;
    },
    clear: () => {
      access = refresh = null;
    },
  };
}

export interface ApiClientOptions {
  baseUrl: string; // e.g. http://localhost:4050/v1
  tokens?: TokenStore;
  locale?: () => 'hi' | 'en';
  fetch?: typeof fetch;
  /** Called once when the session cannot be refreshed (show the login screen). */
  onSessionExpired?: () => void;
  timeoutMs?: number;
  /**
   * Replaces the built-in refresh (web: a same-origin call that uses the httpOnly cookie).
   * Must store the new access token in `tokens` and resolve true, or resolve false.
   */
  refreshSession?: () => Promise<boolean>;
}

export interface RequestOptions {
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined>;
  auth?: boolean; // default true: send the access token and auto-refresh on 401
  signal?: AbortSignal;
}

export type Me = AuthUser & { permissions: string[] };

/**
 * Typed client shared by web and mobile.
 * - Adds Authorization + Accept-Language headers.
 * - On 401, refreshes the session once (concurrent requests share one refresh) and retries.
 * - Turns error responses into ApiError.
 */
export function createApiClient(opts: ApiClientOptions) {
  const tokens = opts.tokens ?? createMemoryTokenStore();
  const doFetch = opts.fetch ?? globalThis.fetch.bind(globalThis);
  const base = opts.baseUrl.replace(/\/$/, '');
  let refreshing: Promise<boolean> | null = null;

  async function raw<T>(
    method: string,
    path: string,
    o: RequestOptions,
    retried: boolean,
  ): Promise<T> {
    const url = new URL(base + path);
    for (const [k, v] of Object.entries(o.query ?? {}))
      if (v !== undefined) url.searchParams.set(k, String(v));

    const headers: Record<string, string> = { accept: 'application/json' };
    if (opts.locale) headers['accept-language'] = opts.locale();
    const binary = o.body instanceof Blob ? o.body : null; // photo uploads are sent as they are
    if (o.body !== undefined) headers['content-type'] = binary?.type || 'application/json';
    const useAuth = o.auth !== false;
    if (useAuth) {
      const at = await tokens.getAccessToken();
      if (at) headers.authorization = `Bearer ${at}`;
    }

    let res: Response;
    try {
      res = await doFetch(url, {
        method,
        headers,
        body: binary ?? (o.body !== undefined ? JSON.stringify(o.body) : undefined),
        signal: o.signal ?? AbortSignal.timeout(opts.timeoutMs ?? 20000),
      });
    } catch (e) {
      throw new ApiError(
        0,
        'NETWORK_ERROR',
        'No internet connection',
        e instanceof Error ? e.message : e,
      );
    }

    const canRefresh = opts.refreshSession ? true : Boolean(await tokens.getRefreshToken());
    if (res.status === 401 && useAuth && !retried && canRefresh) {
      if (await refreshOnce()) return raw<T>(method, path, o, true);
    }

    const text = await res.text();
    const data: unknown = text ? safeJson(text) : undefined;
    if (!res.ok) {
      const err = (
        data as {
          error?: { code?: string; message?: string; details?: unknown; requestId?: string };
        }
      )?.error;
      throw new ApiError(
        res.status,
        err?.code ?? `HTTP_${res.status}`,
        err?.message ?? res.statusText,
        err?.details,
        err?.requestId,
      );
    }
    return data as T;
  }

  /** Single-flight refresh. Returns false (and ends the session) if it fails. */
  function refreshOnce(): Promise<boolean> {
    refreshing ??= (async () => {
      try {
        if (opts.refreshSession) {
          if (await opts.refreshSession()) return true;
          throw new Error('refresh failed');
        }
        const rt = await tokens.getRefreshToken();
        if (!rt) return false;
        const r = await raw<AuthResult>(
          'POST',
          '/auth/refresh',
          { body: { refreshToken: rt }, auth: false },
          true,
        );
        await tokens.setTokens(r);
        return true;
      } catch (e) {
        // A bad connection or a busy server is no reason to log anyone out.
        if (e instanceof ApiError && (e.isNetwork || e.status === 429 || e.status >= 500)) throw e;
        await tokens.clear();
        opts.onSessionExpired?.();
        return false;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  const request = <T>(method: string, path: string, o: RequestOptions = {}) =>
    raw<T>(method, path, o, false);

  /** Stores tokens on a full login; a 2-step challenge is returned untouched. */
  async function storeLogin<T extends LoginResult>(p: Promise<T>): Promise<T> {
    const r = await p;
    if (!isTwoFactorChallenge(r)) await tokens.setTokens(r);
    return r;
  }

  return {
    request,
    get: <T>(path: string, o?: Omit<RequestOptions, 'body'>) => request<T>('GET', path, o),
    post: <T>(path: string, body?: unknown, o?: RequestOptions) =>
      request<T>('POST', path, { ...o, body }),
    patch: <T>(path: string, body?: unknown, o?: RequestOptions) =>
      request<T>('PATCH', path, { ...o, body }),
    put: <T>(path: string, body?: unknown, o?: RequestOptions) =>
      request<T>('PUT', path, { ...o, body }),
    delete: <T>(path: string, o?: RequestOptions) => request<T>('DELETE', path, o),

    auth: {
      requestOtp: (phone: string, locale?: 'hi' | 'en') =>
        request<{
          sent: true;
          phone: string;
          via: LoginBy;
          expiresInSec: number;
          resendInSec: number;
        }>('POST', '/auth/otp/request', {
          body: { phone, locale },
          auth: false,
        }),
      verifyOtp: (phone: string, code: string) =>
        storeLogin(
          request<LoginResult>('POST', '/auth/otp/verify', { body: { phone, code }, auth: false }),
        ),
      google: (idToken: string) =>
        storeLogin(
          request<LoginResult>('POST', '/auth/google', { body: { idToken }, auth: false }),
        ),
      loginWithPassword: (phone: string, password: string) =>
        storeLogin(
          request<LoginResult>('POST', '/auth/password', {
            body: { phone, password },
            auth: false,
          }),
        ),
      changePassword: (body: PasswordChange) =>
        request<{ ok: true; endedOtherDevices: number }>('POST', '/auth/password/change', { body }),
      verifyTwoFactor: (challengeToken: string, code: string) =>
        storeLogin(
          request<AuthResult>('POST', '/auth/2fa/verify', {
            body: { challengeToken, code },
            auth: false,
          }),
        ),
      me: () => request<Me>('GET', '/auth/me'),
      updateProfile: (body: ProfileUpdate) => request<Me>('PATCH', '/auth/me', { body }),
      twoFactorSetup: () => request<TwoFactorSetup>('POST', '/auth/2fa/setup'),
      twoFactorEnable: (code: string) =>
        request<{ recoveryCodes: string[] }>('POST', '/auth/2fa/enable', { body: { code } }),
      twoFactorDisable: (code: string) =>
        request<{ ok: true }>('POST', '/auth/2fa/disable', { body: { code } }),
      sessions: () => request<SessionInfo[]>('GET', '/auth/sessions'),
      endSession: (id: string) => request<{ ok: true }>('DELETE', `/auth/sessions/${id}`),
      endAllSessions: (keepCurrent: boolean) =>
        request<{ ended: number }>('POST', '/auth/sessions/logout-all', { body: { keepCurrent } }),
      async logout(): Promise<void> {
        const rt = await tokens.getRefreshToken();
        try {
          if (rt)
            await request('POST', '/auth/logout', { body: { refreshToken: rt }, auth: false });
        } finally {
          await tokens.clear();
        }
      },
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}
