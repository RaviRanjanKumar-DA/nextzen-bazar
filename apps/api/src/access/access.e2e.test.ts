import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { client } from '../test/http';

let app: INestApplication;
let api: ReturnType<typeof client>;
let prisma: PrismaService;
let admin: { token: string; id: string };
let cust: { token: string; id: string; refresh: string };

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  api = client(app, await app.getUrl());
  prisma = app.get(PrismaService);
  const a = await api.login(TEST_ADMIN_PHONE);
  admin = { token: a.accessToken, id: a.user.id };
  const c = await api.login('9876511111');
  cust = { token: c.accessToken, id: c.user.id, refresh: c.refreshToken };
});

after(async () => {
  await app?.close();
});

test('protected by default: no token → 401', async () => {
  assert.equal((await api.get('/admin/users')).status, 401);
  assert.equal((await api.get('/auth/me')).status, 401);
});

test('public routes still open (health)', async () => {
  assert.equal((await api.get('/health/live')).status, 200);
});

test('customer → 403 on admin routes, with standard error shape', async () => {
  const r = await api.get('/admin/users', cust.token);
  assert.equal(r.status, 403);
  assert.equal(r.body.error?.code, 'FORBIDDEN');
  assert.equal((await api.get('/admin/audit-logs', cust.token)).status, 403);
});

test('/auth/me returns permissions for the frontend', async () => {
  const r = await api.get('/auth/me', cust.token);
  const perms = r.body.permissions as string[];
  assert.ok(perms.includes('orders.create'));
  assert.ok(!perms.includes('users.manage'));
});

test('admin lists and searches users', async () => {
  const all = await api.get('/admin/users', admin.token);
  assert.equal(all.status, 200);
  assert.equal(all.body.total, 2);
  const found = await api.get('/admin/users?q=98765111', admin.token);
  const items = found.body.items as { id: string; roles: string[] }[];
  assert.equal(items.length, 1);
  assert.equal(items[0]?.id, cust.id);
  assert.deepEqual(items[0]?.roles, ['customer']);
  const admins = await api.get('/admin/users?role=admin', admin.token);
  assert.equal(admins.body.total, 1);
  assert.equal((await api.get('/admin/users?pageSize=500', admin.token)).status, 400);
});

test('role grant applies immediately (same token) and is audited with request id', async () => {
  const r = await api.post(`/admin/users/${cust.id}/roles`, { role: 'support' }, admin.token, {
    'x-request-id': 'grant-req-1',
  });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.roles, ['customer', 'support']);

  // support can read users but not manage them — without logging in again
  assert.equal((await api.get('/admin/users', cust.token)).status, 200);
  assert.equal(
    (await api.post(`/admin/users/${admin.id}/block`, { reason: 'test' }, cust.token)).status,
    403,
  );

  const log = await prisma.auditLog.findFirstOrThrow({
    where: { action: 'user.role.grant', entityId: cust.id },
  });
  assert.equal(log.actorId, admin.id);
  assert.equal(log.requestId, 'grant-req-1');
  assert.deepEqual(log.after, { roles: ['customer', 'support'] });

  // revoke → access gone immediately
  const rv = await api.del(`/admin/users/${cust.id}/roles/support`, admin.token);
  assert.deepEqual(rv.body.roles, ['customer']);
  assert.equal((await api.get('/admin/users', cust.token)).status, 403);
});

test('block: existing token stops working at once, sessions revoked; unblock restores login', async () => {
  const b = await api.post(
    `/admin/users/${cust.id}/block`,
    { reason: 'Suspicious activity' },
    admin.token,
  );
  assert.equal(b.status, 200);
  assert.equal(b.body.status, 'blocked');

  assert.equal((await api.get('/auth/me', cust.token)).status, 403);
  assert.equal((await api.post('/auth/refresh', { refreshToken: cust.refresh })).status, 401);

  assert.equal(
    (await api.post(`/admin/users/${cust.id}/unblock`, {}, admin.token)).body.status,
    'active',
  );
  const again = await api.login('9876511111');
  assert.equal((await api.get('/auth/me', again.accessToken)).status, 200);
  assert.equal(
    await prisma.auditLog.count({
      where: { entityId: cust.id, action: { in: ['user.block', 'user.unblock'] } },
    }),
    2,
  );
});

test('safety rules: no self-block, no removing own admin, unknown role/user', async () => {
  assert.equal(
    (await api.post(`/admin/users/${admin.id}/block`, { reason: 'oops' }, admin.token)).status,
    400,
  );
  assert.equal((await api.del(`/admin/users/${admin.id}/roles/admin`, admin.token)).status, 400);
  assert.equal(
    (await api.post(`/admin/users/${cust.id}/roles`, { role: 'superhero' }, admin.token)).status,
    400,
  );
  assert.equal(
    (await api.get('/admin/users/00000000-0000-4000-8000-000000000000', admin.token)).status,
    404,
  );
  assert.equal((await api.get('/admin/users/not-a-uuid', admin.token)).status, 400);
});

test('audit log endpoint filters by entity and action', async () => {
  const r = await api.get(
    `/admin/audit-logs?entityType=user&entityId=${cust.id}&action=user.`,
    admin.token,
  );
  assert.equal(r.status, 200);
  const actions = (r.body.items as { action: string }[]).map((i) => i.action);
  assert.ok(actions.includes('user.block') && actions.includes('user.role.grant'));
  assert.ok(actions.every((a) => a.startsWith('user.')));
});

test('rate limit: 21st auth call in a minute → 429 with Retry-After', async () => {
  await api.clearLimits();
  let last = { status: 0, headers: new Headers() };
  for (let i = 0; i < 21; i++)
    last = await api.post('/auth/refresh', { refreshToken: 'x'.repeat(30) });
  assert.equal(last.status, 429);
  assert.ok(Number(last.headers.get('retry-after')) > 0);
  assert.equal(last.headers.get('x-ratelimit-limit'), '20');
  assert.equal(last.headers.get('x-ratelimit-remaining'), '0');
});
