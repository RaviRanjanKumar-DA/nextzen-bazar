import assert from 'node:assert/strict';
import type { INestApplication } from '@nestjs/common';
import type { AuthResult } from '@nextzen/shared';
import { normalizeIndianMobile } from '@nextzen/shared';
import type Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';

/** Small HTTP client for e2e tests against a running test app. */
export function client(app: INestApplication, base: string) {
  async function call(
    method: string,
    path: string,
    opts: { body?: unknown; token?: string; headers?: Record<string, string> } = {},
  ) {
    const res = await fetch(`${base}/v1${path}`, {
      method,
      headers: {
        ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
        ...opts.headers,
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
    const text = await res.text();
    return {
      status: res.status,
      headers: res.headers,
      body: (text ? JSON.parse(text) : {}) as Record<string, unknown> & {
        error?: Record<string, unknown>;
      },
    };
  }

  /** Clears OTP cooldowns and rate-limit counters (tests share one IP). */
  async function clearLimits(phone?: string) {
    const redis = app.get<Redis>(REDIS);
    const keys = [...(await redis.keys('otp:rl:*')), ...(await redis.keys('rl:*'))];
    if (phone) keys.push(`otp:cooldown:${normalizeIndianMobile(phone) ?? phone}`);
    if (keys.length) await redis.del(...keys);
  }

  async function login(phone: string): Promise<AuthResult> {
    await clearLimits(phone);
    const r1 = await call('POST', '/auth/otp/request', { body: { phone } });
    assert.equal(r1.status, 200, JSON.stringify(r1.body));
    const r2 = await call('POST', '/auth/otp/verify', { body: { phone, code: '123456' } });
    assert.equal(r2.status, 200, JSON.stringify(r2.body));
    return r2.body as unknown as AuthResult;
  }

  return {
    get: (path: string, token?: string) => call('GET', path, { token }),
    post: (path: string, body: unknown, token?: string, headers?: Record<string, string>) =>
      call('POST', path, { body, token, headers }),
    del: (path: string, token?: string) => call('DELETE', path, { token }),
    put: (path: string, body: unknown, token?: string) => call('PUT', path, { body, token }),
    patch: (path: string, body: unknown, token?: string) => call('PATCH', path, { body, token }),
    login,
    clearLimits,
  };
}
