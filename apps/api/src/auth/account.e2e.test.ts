import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import type { SessionInfo } from '@nextzen/shared';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { client } from '../test/http';
import { currentStep, totpAt } from './totp';

let app: INestApplication;
let api: ReturnType<typeof client>;
let prisma: PrismaService;
let redis: Redis;

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  api = client(app, await app.getUrl());
  prisma = app.get(PrismaService);
  redis = app.get<Redis>(REDIS);
});

after(async () => {
  await app?.close();
});

const ua = (s: string) => ({ 'user-agent': s });

test('profile: edit name, email, language; duplicate email is refused', async () => {
  const a = await api.login('9876533001');
  const b = await api.login('9876533002');
  const r = await api.patch(
    '/auth/me',
    { name: 'Asha Devi', email: 'Asha@Example.in', locale: 'en' },
    a.accessToken,
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.name, 'Asha Devi');
  assert.equal(r.body.email, 'asha@example.in');
  assert.equal(r.body.locale, 'en');
  assert.ok(Array.isArray(r.body.permissions));

  const dup = await api.patch('/auth/me', { email: 'asha@example.in' }, b.accessToken);
  assert.equal(dup.status, 409);
  assert.equal((await api.patch('/auth/me', {}, b.accessToken)).status, 400);
  assert.equal((await api.patch('/auth/me', { email: '' }, a.accessToken)).body.email, null);
  const log = await prisma.auditLog.findFirst({
    where: { action: 'user.profile.update', entityId: a.user.id },
  });
  assert.ok(log);
});

test('devices: list, end one (works instantly), log out all others', async () => {
  const phone = '9876533010';
  const first = await api.login(phone);
  // second device
  await api.clearLimits(phone);
  await api.post('/auth/otp/request', { phone });
  const second = await api.post(
    '/auth/otp/verify',
    { phone, code: '123456' },
    undefined,
    ua('Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile'),
  );
  const secondToken = second.body.accessToken as string;

  const list = (await api.get('/auth/sessions', secondToken)).body as unknown as SessionInfo[];
  assert.equal(list.length, 2);
  assert.equal(list.filter((s) => s.current).length, 1);
  const other = list.find((s) => !s.current)!;

  // New-login alert went to the user.
  const alert = await prisma.notification.findFirst({
    where: { userId: first.user.id, event: 'auth.new_login' },
  });
  assert.match(alert?.body ?? '', /Chrome on Android/);

  assert.equal((await api.del(`/auth/sessions/${other.id}`, secondToken)).status, 200);
  assert.equal((await api.get('/auth/me', first.accessToken)).status, 401, 'ended at once');
  assert.equal((await api.post('/auth/refresh', { refreshToken: first.refreshToken })).status, 401);
  assert.equal((await api.del(`/auth/sessions/${other.id}`, secondToken)).status, 404);

  // Someone else's device id → 404 (not theirs).
  const stranger = await api.login('9876533011');
  const theirs = (await api.get('/auth/sessions', stranger.accessToken))
    .body as unknown as SessionInfo[];
  assert.equal((await api.del(`/auth/sessions/${theirs[0]!.id}`, secondToken)).status, 404);

  const third = await api.login(phone);
  const all = await api.post('/auth/sessions/logout-all', { keepCurrent: true }, third.accessToken);
  assert.equal(all.body.ended, 1);
  assert.equal((await api.get('/auth/me', secondToken)).status, 401);
  assert.equal((await api.get('/auth/me', third.accessToken)).status, 200);
  await api.post('/auth/sessions/logout-all', { keepCurrent: false }, third.accessToken);
  assert.equal((await api.get('/auth/me', third.accessToken)).status, 401);
});

test('2-step: setup, enable, login needs the code, recovery code works once, disable', async () => {
  const phone = '9876533020';
  const u = await api.login(phone);
  assert.equal(u.user.twoFactorEnabled, false);
  const setup = await api.post('/auth/2fa/setup', {}, u.accessToken);
  assert.equal(setup.status, 200);
  const secret = setup.body.secret as string;
  assert.match(setup.body.otpauthUrl as string, /^otpauth:\/\/totp\//);

  assert.equal((await api.post('/auth/2fa/enable', { code: '000000' }, u.accessToken)).status, 400);
  const step = currentStep();
  const en = await api.post('/auth/2fa/enable', { code: totpAt(secret, step) }, u.accessToken);
  assert.equal(en.status, 200, JSON.stringify(en.body));
  const recovery = en.body.recoveryCodes as string[];
  assert.equal(recovery.length, 8);
  const row = await prisma.user.findUniqueOrThrow({ where: { phone: `+91${phone}` } });
  assert.ok(row.totpSecretEnc && !row.totpSecretEnc.includes(secret), 'secret stored encrypted');
  assert.ok(!row.totpRecovery.includes(recovery[0]!), 'recovery codes stored hashed');

  // Login now returns a challenge, not tokens.
  await api.clearLimits(phone);
  await api.post('/auth/otp/request', { phone });
  const l = await api.post('/auth/otp/verify', { phone, code: '123456' });
  assert.equal(l.body.twoFactorRequired, true);
  assert.equal(l.body.accessToken, undefined);
  const challengeToken = l.body.challengeToken as string;

  const wrong = await api.post('/auth/2fa/verify', { challengeToken, code: '111111' });
  assert.equal(wrong.status, 401);
  assert.match(String(wrong.body.error?.message), /tries left/);

  // A code already used (at enable) cannot be used again.
  await redis.del(...(await redis.keys('rl:*')));
  const reused = await api.post('/auth/2fa/verify', {
    challengeToken,
    code: totpAt(secret, step),
  });
  assert.equal(reused.status, 401, 'same code twice is refused');

  const ok = await api.post('/auth/2fa/verify', { challengeToken, code: recovery[0] });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.ok(ok.body.accessToken);
  assert.equal((ok.body.user as { twoFactorEnabled: boolean }).twoFactorEnabled, true);
  // Challenge is single use.
  assert.equal(
    (await api.post('/auth/2fa/verify', { challengeToken, code: recovery[1] })).status,
    401,
  );

  // Recovery code is one-time.
  await api.clearLimits(phone);
  await api.post('/auth/otp/request', { phone });
  const l2 = await api.post('/auth/otp/verify', { phone, code: '123456' });
  const again = await api.post('/auth/2fa/verify', {
    challengeToken: l2.body.challengeToken,
    code: recovery[0],
  });
  assert.equal(again.status, 401);

  const token = ok.body.accessToken as string;
  assert.equal((await api.post('/auth/2fa/disable', { code: '123456' }, token)).status, 400);
  assert.equal((await api.post('/auth/2fa/disable', { code: recovery[2] }, token)).status, 200);
  const me = await api.get('/auth/me', token);
  assert.equal(me.body.twoFactorEnabled, false);
});

test('too many wrong codes ends the login', async () => {
  const phone = '9876533021';
  const u = await api.login(phone);
  const s = await api.post('/auth/2fa/setup', {}, u.accessToken);
  await api.post(
    '/auth/2fa/enable',
    { code: totpAt(s.body.secret as string, currentStep()) },
    u.accessToken,
  );
  await api.clearLimits(phone);
  await api.post('/auth/otp/request', { phone });
  const l = await api.post('/auth/otp/verify', { phone, code: '123456' });
  let last;
  for (let i = 0; i < 5; i++)
    last = await api.post('/auth/2fa/verify', {
      challengeToken: l.body.challengeToken,
      code: '222222',
    });
  assert.match(String(last?.body.error?.message), /Too many/);
});

test('staff: add by phone before first login; rules apply; 2-step reset', async () => {
  const owner = await api.login(TEST_ADMIN_PHONE);
  const inv = await api.post(
    '/admin/users',
    { phone: '98765 33030', name: 'Amit Kumar', roles: ['executive'] },
    owner.accessToken,
  );
  assert.equal(inv.status, 201, JSON.stringify(inv.body));
  assert.deepEqual(inv.body.roles, ['customer', 'executive']);
  assert.equal(inv.body.lastLoginAt, null);

  const dup = await api.post(
    '/admin/users',
    { phone: '9876533030', roles: ['executive'] },
    owner.accessToken,
  );
  assert.equal(dup.status, 409);
  const bad = await api.post(
    '/admin/users',
    { phone: '9876533031', roles: ['super_admin'] },
    owner.accessToken,
  );
  assert.equal(bad.status, 403);
  assert.equal(
    await prisma.user.count({ where: { phone: '+919876533031' } }),
    0,
    'nothing created when refused',
  );

  // Executive logs in for the first time and already has the role.
  const exec = await api.login('9876533030');
  assert.deepEqual(exec.user.roles, ['customer', 'executive']);
  assert.equal(exec.user.name, 'Amit Kumar');
  assert.equal(exec.isNewUser, false);

  // A manager cannot add an admin.
  const mgrUser = await api.login('9876533032');
  await api.post(`/admin/users/${mgrUser.user.id}/roles`, { role: 'manager' }, owner.accessToken);
  const m = await api.login('9876533032');
  const asMgr = await api.post(
    '/admin/users',
    { phone: '9876533033', roles: ['admin'] },
    m.accessToken,
  );
  assert.equal(asMgr.status, 403);

  // Owner resets the executive's 2-step.
  const s = await api.post('/auth/2fa/setup', {}, exec.accessToken);
  await api.post(
    '/auth/2fa/enable',
    { code: totpAt(s.body.secret as string, currentStep()) },
    exec.accessToken,
  );
  const list = await api.get(`/admin/users/${exec.user.id}`, owner.accessToken);
  assert.equal(list.body.twoFactorEnabled, true);
  const reset = await api.post(`/admin/users/${exec.user.id}/2fa/reset`, {}, owner.accessToken);
  assert.equal(reset.status, 200);
  assert.equal(reset.body.twoFactorEnabled, false);
  assert.equal(
    (await api.post(`/admin/users/${owner.user.id}/2fa/reset`, {}, owner.accessToken)).status,
    400,
  );
});

test('password: owner logs in with the seeded password; lockout; staff can change it', async () => {
  const { TEST_ADMIN_PASSWORD } = await import('../test/test-env');
  await redis.del(...(await redis.keys('rl:*')), 'pwd:fail:+919999900001');
  const ok = await api.post('/auth/password', {
    phone: '99999 00001',
    password: TEST_ADMIN_PASSWORD,
  });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.ok((ok.body.user as { roles: string[] }).roles.includes('super_admin'));
  assert.equal((ok.body.user as { hasPassword: boolean }).hasPassword, true);
  const row = await prisma.user.findUniqueOrThrow({ where: { phone: '+919999900001' } });
  assert.ok(
    row.passwordHash?.startsWith('scrypt$') && !row.passwordHash.includes(TEST_ADMIN_PASSWORD),
  );

  // Unknown number and wrong password give the same answer.
  const unknown = await api.post('/auth/password', { phone: '9876599999', password: 'whatever1' });
  assert.equal(unknown.status, 401);
  for (let i = 0; i < 5; i++)
    await api.post('/auth/password', { phone: '9999900001', password: 'wrong-pass' });
  await redis.del(...(await redis.keys('rl:*')));
  const locked = await api.post('/auth/password', {
    phone: '9999900001',
    password: TEST_ADMIN_PASSWORD,
  });
  assert.equal(locked.status, 429, 'locked after 5 wrong tries');
  await redis.del('pwd:fail:+919999900001');

  // Customers cannot set a password.
  const cust = await api.login('9876533040');
  assert.equal(
    (await api.post('/auth/password/change', { newPassword: 'Good-Pass-77' }, cust.accessToken))
      .status,
    403,
  );
  // Owner changes it: needs the current one; weak ones refused; other devices logged out.
  const token = ok.body.accessToken as string;
  const other = await api.login('9999900001');
  assert.equal(
    (
      await api.post(
        '/auth/password/change',
        { currentPassword: 'nope', newPassword: 'Good-Pass-77' },
        token,
      )
    ).status,
    400,
  );
  assert.equal(
    (
      await api.post(
        '/auth/password/change',
        { currentPassword: TEST_ADMIN_PASSWORD, newPassword: '12345678' },
        token,
      )
    ).status,
    400,
  );
  const ch = await api.post(
    '/auth/password/change',
    { currentPassword: TEST_ADMIN_PASSWORD, newPassword: 'Good-Pass-77' },
    token,
  );
  assert.equal(ch.status, 200, JSON.stringify(ch.body));
  assert.ok((ch.body.endedOtherDevices as number) >= 1);
  assert.equal((await api.get('/auth/me', other.accessToken)).status, 401);
  assert.equal((await api.get('/auth/me', token)).status, 200);
  await redis.del(...(await redis.keys('rl:*')));
  assert.equal(
    (await api.post('/auth/password', { phone: '9999900001', password: 'Good-Pass-77' })).status,
    200,
  );

  // Re-seeding never resets a changed password.
  const { seed } = await import('../db/seed');
  await seed(prisma, '+919999900001', TEST_ADMIN_PASSWORD);
  await redis.del(...(await redis.keys('rl:*')));
  assert.equal(
    (await api.post('/auth/password', { phone: '9999900001', password: 'Good-Pass-77' })).status,
    200,
  );
});
