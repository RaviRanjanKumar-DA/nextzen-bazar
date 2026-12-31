import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatPhone,
  isSameOrigin,
  refreshCookieOptions,
  safeNext,
  toBrowserSession,
} from './auth-utils.ts';

test('safeNext blocks open redirects', () => {
  assert.equal(safeNext('/account'), '/account');
  assert.equal(safeNext('/a?b=1'), '/a?b=1');
  for (const bad of ['https://evil.com', '//evil.com', '/\\evil.com', 'account', '', null])
    assert.equal(safeNext(bad), '/');
});

test('refresh cookie is httpOnly, lax, expires with the token', () => {
  const o = refreshCookieOptions('2030-01-01T00:00:00.000Z', true);
  assert.equal(o.httpOnly, true);
  assert.equal(o.sameSite, 'lax');
  assert.equal(o.secure, true);
  assert.equal(o.expires.toISOString(), '2030-01-01T00:00:00.000Z');
});

test('browser session never contains the refresh token', () => {
  const s = toBrowserSession({
    accessToken: 'a',
    accessTokenExpiresIn: 900,
    refreshToken: 'SECRET',
    refreshTokenExpiresAt: '2030-01-01T00:00:00.000Z',
    user: {
      id: 'u',
      phone: null,
      email: null,
      name: null,
      locale: 'hi',
      roles: [],
      twoFactorEnabled: false,
      hasPassword: false,
      whatsappAlerts: true,
    },
    isNewUser: true,
  });
  assert.ok(!JSON.stringify(s).includes('SECRET'));
  assert.equal(s.accessToken, 'a');
});

test('isSameOrigin and formatPhone', () => {
  assert.equal(isSameOrigin('http://localhost:3050', 'localhost:3050'), true);
  assert.equal(isSameOrigin('https://evil.com', 'localhost:3050'), false);
  assert.equal(isSameOrigin(null, 'localhost:3050'), true);
  assert.equal(formatPhone('+919876543210'), '+91 98765 43210');
});
