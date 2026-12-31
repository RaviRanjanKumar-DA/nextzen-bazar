import { NextResponse, type NextRequest } from 'next/server';
import type { AuthResult } from '@nextzen/shared';
import { webServerHeaders } from '@/lib/web-server';
import {
  isSameOrigin,
  REFRESH_COOKIE,
  refreshCookieOptions,
  toBrowserSession,
} from '@/lib/auth-utils';

/**
 * Session endpoints for the website (backend-for-frontend):
 *   POST /api/session/otp-verify | google | password | 2fa-verify | refresh | logout
 * They call the API server-side and keep the refresh token in an httpOnly cookie,
 * so page JavaScript only ever holds the short-lived access token (in memory).
 */
const API = `${process.env.NEXT_PUBLIC_API_URL}/v1`;
const LOGIN_PATHS: Record<string, string> = {
  'otp-verify': '/auth/otp/verify',
  google: '/auth/google',
  '2fa-verify': '/auth/2fa/verify',
  password: '/auth/password',
};

function forwardHeaders(req: NextRequest): HeadersInit {
  const h: Record<string, string> = { 'content-type': 'application/json' };
  // The visitor's own address, for the API's limits and audit log.
  const xff = req.headers.get('x-forwarded-for');
  if (xff) h['x-forwarded-for'] = xff;
  const ip = req.headers.get('x-real-ip') ?? xff?.split(',')[0]?.trim();
  Object.assign(h, webServerHeaders(ip));
  for (const k of ['user-agent', 'accept-language']) {
    const v = req.headers.get(k);
    if (v) h[k] = v;
  }
  return h;
}

const fail = (status: number, code: string, message: string) =>
  NextResponse.json({ error: { code, message } }, { status });

export async function POST(req: NextRequest, ctx: { params: Promise<{ action: string }> }) {
  const { action } = await ctx.params;
  if (!isSameOrigin(req.headers.get('origin'), req.headers.get('host')))
    return fail(403, 'FORBIDDEN', 'Cross-site request blocked');

  const secure = process.env.NODE_ENV === 'production';
  const rt = req.cookies.get(REFRESH_COOKIE)?.value;

  if (action === 'logout') {
    if (rt)
      await fetch(`${API}/auth/logout`, {
        method: 'POST',
        headers: forwardHeaders(req),
        body: JSON.stringify({ refreshToken: rt }),
      }).catch(() => undefined); // log out locally even if the API is down
    const res = new NextResponse(null, { status: 204 });
    res.cookies.delete(REFRESH_COOKIE);
    return res;
  }

  let path: string;
  let body: unknown;
  if (action === 'refresh') {
    if (!rt) return fail(401, 'NO_SESSION', 'Not logged in');
    path = '/auth/refresh';
    body = { refreshToken: rt };
  } else if (LOGIN_PATHS[action]) {
    path = LOGIN_PATHS[action];
    body = await req.json().catch(() => ({}));
  } else {
    return fail(404, 'NOT_FOUND', 'Unknown session action');
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${API}${path}`, {
      method: 'POST',
      headers: forwardHeaders(req),
      body: JSON.stringify(body),
      cache: 'no-store',
    });
  } catch {
    return fail(503, 'API_UNAVAILABLE', 'Service unavailable, please try again');
  }

  const data: unknown = await upstream.json().catch(() => ({}));
  if (!upstream.ok) {
    const res = NextResponse.json(data, { status: upstream.status });
    if (action === 'refresh' && upstream.status === 401) res.cookies.delete(REFRESH_COOKIE);
    return res;
  }
  // 2-step on: pass the challenge through; no cookie until the code is checked.
  if ((data as { twoFactorRequired?: boolean }).twoFactorRequired)
    return NextResponse.json(data, { headers: { 'cache-control': 'no-store' } });
  const result = data as AuthResult;
  const res = NextResponse.json(toBrowserSession(result), {
    headers: { 'cache-control': 'no-store' },
  });
  res.cookies.set(
    REFRESH_COOKIE,
    result.refreshToken,
    refreshCookieOptions(result.refreshTokenExpiresAt, secure),
  );
  return res;
}
