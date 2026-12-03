// Pure helpers for the web session (no Next.js imports, so node:test can run them directly).
import type { AuthResult } from '@nextzen/shared';

export const REFRESH_COOKIE = 'nz_rt';
export const LOCALE_COOKIE = 'nz_locale';

/** Only same-site relative paths, so ?next= cannot redirect to another website. */
export function safeNext(next: string | null | undefined, fallback = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\'))
    return fallback;
  return next;
}

/** httpOnly cookie that holds the refresh token; JavaScript in the page never sees it. */
export function refreshCookieOptions(expiresAtIso: string, secure: boolean) {
  return {
    httpOnly: true,
    secure,
    sameSite: 'lax' as const,
    path: '/',
    expires: new Date(expiresAtIso),
  };
}

/** What the browser receives after login/refresh: everything except the refresh token. */
export function toBrowserSession(r: AuthResult) {
  return {
    accessToken: r.accessToken,
    accessTokenExpiresIn: r.accessTokenExpiresIn,
    user: r.user,
    isNewUser: r.isNewUser,
  };
}
export type BrowserSession = ReturnType<typeof toBrowserSession>;

/** Rejects cross-site POSTs to the session endpoints (defence on top of SameSite=Lax). */
export function isSameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin) return true; // same-origin fetches from older browsers / server calls
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/** "+919876543210" → "+91 98765 43210" */
export function formatPhone(e164: string | null | undefined): string {
  const m = e164?.match(/^\+91(\d{5})(\d{5})$/);
  return m ? `+91 ${m[1]} ${m[2]}` : (e164 ?? '');
}
