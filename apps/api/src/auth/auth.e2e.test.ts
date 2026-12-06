import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import type { AuthResult } from '@nextzen/shared';
import { PrismaService } from '../prisma/prisma.service';

let app: INestApplication;
let base: string;
let prisma: PrismaService;
const CODE = '123456'; // OTP_MOCK_CODE

async function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(`${base}/v1${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as Record<string, unknown> };
}

/** Tests share one IP and reuse numbers, so clear cooldown + IP limits between logins. */
async function clearLimits(phone?: string) {
  const { REDIS } = await import('../redis/redis.module');
  const redis = app.get<import('ioredis').default>(REDIS);
  const keys = [...(await redis.keys('otp:rl:ip:*')), ...(await redis.keys('rl:*'))];
  if (phone) keys.push(`otp:cooldown:${phone}`);
  if (keys.length) await redis.del(...keys);
}

async function login(phone: string): Promise<AuthResult> {
  const { normalizeIndianMobile } = await import('@nextzen/shared');
  await clearLimits(normalizeIndianMobile(phone) ?? phone);
  const r1 = await post('/auth/otp/request', { phone });
  assert.equal(r1.status, 200, JSON.stringify(r1.body));
  const r2 = await post('/auth/otp/verify', { phone, code: CODE });
  assert.equal(r2.status, 200, JSON.stringify(r2.body));
  return r2.body as unknown as AuthResult;
}

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  base = await app.getUrl();
  prisma = app.get(PrismaService);
});

after(async () => {
  await app?.close();
});

test('invalid phone → 400 with field details', async () => {
  const r = await post('/auth/otp/request', { phone: '12345' });
  assert.equal(r.status, 400);
  const err = r.body.error as { details: { field: string }[] };
  assert.equal(err.details[0]?.field, 'phone');
});

test('new user: OTP login creates customer with wallet, identity and audit entry', async () => {
  const res = await login('9876500001');
  assert.equal(res.isNewUser, true);
  assert.equal(res.user.phone, '+919876500001');
  assert.deepEqual(res.user.roles, ['customer']);
  assert.ok(res.accessToken && res.refreshToken);
  assert.equal(res.accessTokenExpiresIn, 900);

  const u = await prisma.user.findUniqueOrThrow({
    where: { phone: '+919876500001' },
    include: { wallet: true, identities: true },
  });
  assert.equal(u.wallet?.balancePaise, 0);
  assert.equal(u.identities[0]?.provider, 'phone');
  assert.ok(u.phoneVerifiedAt);
  assert.equal(
    await prisma.auditLog.count({ where: { actorId: u.id, action: 'auth.login.otp' } }),
    1,
  );
});

test('returning user: same account, isNewUser false', async () => {
  const res = await login('+91 98765-00001');
  assert.equal(res.isNewUser, false);
  assert.equal(await prisma.user.count({ where: { phone: '+919876500001' } }), 1);
});

test('wrong code → 401; 6th try → 429 and code burned', async () => {
  const phone = '9876500002';
  await clearLimits();
  await post('/auth/otp/request', { phone });
  for (let i = 1; i <= 5; i++) {
    const r = await post('/auth/otp/verify', { phone, code: '000000' });
    assert.equal(r.status, 401, `attempt ${i}`);
  }
  const r6 = await post('/auth/otp/verify', { phone, code: '000000' });
  assert.equal(r6.status, 429);
  const r7 = await post('/auth/otp/verify', { phone, code: CODE });
  assert.equal(r7.status, 401, 'even the right code fails once burned');
});

test('resend cooldown → 429 on immediate second request', async () => {
  const phone = '9876500003';
  await clearLimits();
  assert.equal((await post('/auth/otp/request', { phone })).status, 200);
  const again = await post('/auth/otp/request', { phone });
  assert.equal(again.status, 429);
  assert.equal((again.body.error as { code: string }).code, 'TOO_MANY_REQUESTS');
});

test('GET /auth/me needs a valid access token', async () => {
  const { accessToken } = await login('9876500004');
  const ok = await fetch(`${base}/v1/auth/me`, {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  assert.equal(ok.status, 200);
  assert.equal(((await ok.json()) as { phone: string }).phone, '+919876500004');

  assert.equal((await fetch(`${base}/v1/auth/me`)).status, 401);
  const bad = await fetch(`${base}/v1/auth/me`, {
    headers: { authorization: `Bearer ${accessToken}x` },
  });
  assert.equal(bad.status, 401);
});

test('refresh rotates tokens; reusing an old refresh token kills the whole session', async () => {
  const first = await login('9876500005');
  const r1 = await post('/auth/refresh', { refreshToken: first.refreshToken });
  assert.equal(r1.status, 200);
  const second = r1.body as unknown as AuthResult;
  assert.notEqual(second.refreshToken, first.refreshToken);

  // Attacker replays the old token → rejected, and the new one is revoked too.
  assert.equal((await post('/auth/refresh', { refreshToken: first.refreshToken })).status, 401);
  assert.equal((await post('/auth/refresh', { refreshToken: second.refreshToken })).status, 401);
  // Each use of a revoked token is logged (old token, then the family-revoked new one).
  assert.equal(
    await prisma.auditLog.count({ where: { action: 'auth.refresh.reuse_detected' } }),
    2,
  );
});

test('logout revokes the refresh token', async () => {
  const s = await login('9876500006');
  assert.equal((await post('/auth/logout', { refreshToken: s.refreshToken })).status, 200);
  assert.equal((await post('/auth/refresh', { refreshToken: s.refreshToken })).status, 401);
});

test('blocked user cannot log in', async () => {
  await login('9876500007');
  await prisma.user.update({ where: { phone: '+919876500007' }, data: { status: 'blocked' } });
  await clearLimits('+919876500007');
  await post('/auth/otp/request', { phone: '9876500007' });
  const r = await post('/auth/otp/verify', { phone: '9876500007', code: CODE });
  assert.equal(r.status, 403);
});

test('seeded admin logs in with admin + customer roles', async () => {
  const res = await login(TEST_ADMIN_PHONE);
  assert.deepEqual(res.user.roles, ['admin', 'customer', 'super_admin']);
});

test('Google login (mock token): creates user, then links by same email', async () => {
  const r1 = await post('/auth/google', { idToken: 'mock:Priya@Example.com:Priya Kumari' });
  assert.equal(r1.status, 200, JSON.stringify(r1.body));
  const a = r1.body as unknown as AuthResult;
  assert.equal(a.isNewUser, true);
  assert.equal(a.user.email, 'priya@example.com');
  assert.equal(a.user.name, 'Priya Kumari');

  const r2 = await post('/auth/google', { idToken: 'mock:priya@example.com' });
  assert.equal((r2.body as unknown as AuthResult).user.id, a.user.id);
  assert.equal((await post('/auth/google', { idToken: 'not-a-token-at-all' })).status, 401);
});

test('per-phone send limit: 4th code in 10 minutes → 429', async () => {
  const phone = '+919876500008';
  for (let i = 1; i <= 3; i++) {
    await clearLimits(phone);
    assert.equal((await post('/auth/otp/request', { phone })).status, 200, `send ${i}`);
  }
  await clearLimits(phone);
  assert.equal((await post('/auth/otp/request', { phone })).status, 429);
});
