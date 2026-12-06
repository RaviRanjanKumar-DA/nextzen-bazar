import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { client } from '../test/http';
import { AdminAiService } from './admin-ai.service';

let app: INestApplication;
let api: ReturnType<typeof client>;
let prisma: PrismaService;
type U = { token: string; id: string };
let owner: U; // Super Admin (seeded main user)
let adm: U; // Admin
let mgr: U; // Manager
let cust: U;

const login = async (phone: string): Promise<U> => {
  const r = await api.login(phone);
  return { token: r.accessToken, id: r.user.id };
};

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  api = client(app, await app.getUrl());
  prisma = app.get(PrismaService);
  owner = await login(TEST_ADMIN_PHONE);
  adm = await login('9876522221');
  mgr = await login('9876522222');
  cust = await login('9876522223');
  assert.equal(
    (await api.post(`/admin/users/${adm.id}/roles`, { role: 'admin' }, owner.token)).status,
    200,
  );
});

after(async () => {
  await app?.close();
});

test('seed: owner is Super Admin with every permission; new roles exist', async () => {
  const me = await api.get('/auth/me', owner.token);
  assert.ok((me.body.roles as string[]).includes('super_admin'));
  const perms = me.body.permissions as string[];
  assert.equal(perms.length, await prisma.permission.count());
  const roles = (await api.get('/admin/roles', owner.token)).body as unknown as { key: string }[];
  const keys = roles.map((r) => r.key);
  for (const k of ['super_admin', 'admin', 'manager', 'executive']) assert.ok(keys.includes(k), k);
  assert.equal(keys[0], 'super_admin');
});

test('Super Admin cannot be granted, removed or blocked', async () => {
  const grant = await api.post(
    `/admin/users/${mgr.id}/roles`,
    { role: 'super_admin' },
    owner.token,
  );
  assert.equal(grant.status, 403);
  assert.equal(
    (await api.del(`/admin/users/${owner.id}/roles/super_admin`, owner.token)).status,
    403,
  );
  assert.equal(
    (await api.post(`/admin/users/${owner.id}/block`, { reason: 'test test' }, adm.token)).status,
    403,
  );
  assert.equal((await api.del(`/admin/users/${owner.id}/roles/admin`, adm.token)).status, 403);
});

test('only the Super Admin makes or changes Admins; no handing out powers you lack', async () => {
  assert.equal(
    (await api.post(`/admin/users/${mgr.id}/roles`, { role: 'admin' }, adm.token)).status,
    403,
  );
  const other = await login('9876522224');
  assert.equal(
    (await api.post(`/admin/users/${other.id}/roles`, { role: 'admin' }, owner.token)).status,
    200,
  );
  assert.equal(
    (await api.post(`/admin/users/${other.id}/block`, { reason: 'test test' }, adm.token)).status,
    403,
  );
  // Admin can give Manager
  assert.equal(
    (await api.post(`/admin/users/${mgr.id}/roles`, { role: 'manager' }, adm.token)).status,
    200,
  );
  // A manager-level user cannot manage users at all
  assert.equal(
    (await api.post(`/admin/users/${cust.id}/roles`, { role: 'executive' }, mgr.token)).status,
    403,
  );
});

test('custom roles: create, escalation blocked, edits apply immediately, delete rules', async () => {
  const c = await api.post(
    '/admin/roles',
    { name: 'Field Sales Team', permissions: ['orders.read.all', 'chat.use'] },
    owner.token,
  );
  assert.equal(c.status, 201, JSON.stringify(c.body));
  assert.equal(c.body.key, 'field_sales_team');
  assert.equal(c.body.isSystem, false);
  assert.equal(
    (await api.post('/admin/roles', { name: 'Field Sales Team' }, owner.token)).status,
    409,
  );
  assert.equal(
    (await api.post('/admin/roles', { name: 'Bad', permissions: ['nope.x'] }, owner.token)).status,
    400,
  );

  // Role editor without ai.manage cannot create/grant roles containing it
  const editor = await api.post(
    '/admin/roles',
    { name: 'Role Editor', permissions: ['roles.manage', 'users.read.all'] },
    owner.token,
  );
  assert.equal(editor.status, 201);
  const ed = await login('9876522225');
  await api.post(`/admin/users/${ed.id}/roles`, { role: 'role_editor' }, owner.token);
  assert.equal(
    (await api.post('/admin/roles', { name: 'Sneaky', permissions: ['ai.manage'] }, ed.token))
      .status,
    403,
  );
  assert.equal(
    (await api.patch('/admin/roles/executive', { permissions: ['ai.manage'] }, ed.token)).status,
    403,
  );
  assert.equal(
    (
      await api.post(
        '/admin/roles',
        { name: 'Viewer Only', permissions: ['users.read.all'] },
        ed.token,
      )
    ).status,
    201,
  );
  assert.equal(
    (await api.patch('/admin/roles/super_admin', { name: 'Owner' }, owner.token)).status,
    403,
  );
  assert.equal((await api.patch('/admin/roles/admin', { name: 'Admins' }, adm.token)).status, 403);

  // Manager can read audit logs → remove audit.read from Manager → 403 on the very next request
  assert.equal((await api.get('/admin/audit-logs', mgr.token)).status, 200);
  const mgrRole = (await api.get('/admin/roles', owner.token)).body as unknown as {
    key: string;
    permissions: string[];
  }[];
  const perms = mgrRole
    .find((r) => r.key === 'manager')!
    .permissions.filter((p) => p !== 'audit.read');
  assert.equal(
    (await api.patch('/admin/roles/manager', { permissions: perms }, owner.token)).status,
    200,
  );
  assert.equal((await api.get('/admin/audit-logs', mgr.token)).status, 403);

  assert.equal((await api.del('/admin/roles/manager', owner.token)).status, 400);
  assert.equal((await api.del('/admin/roles/role_editor', owner.token)).status, 409);
  assert.equal((await api.del('/admin/roles/field_sales_team', owner.token)).status, 204);
});

test('contact defaults to the support number until set', async () => {
  const r = await api.get('/admin/settings/contact', owner.token);
  assert.equal(r.body.phone, '+918851015209');
  assert.equal(r.body.whatsapp, '+918851015209');
});

test('contact & social links: validated, public via /site, admin-only edit', async () => {
  const bad = await api.put(
    '/admin/settings/contact',
    { instagram: 'http://insta.com/x', whatsapp: '123' },
    owner.token,
  );
  assert.equal(bad.status, 400);
  const body = {
    phone: '8851015209',
    whatsapp: '98765 43210',
    email: 'support@example.com',
    instagram: 'https://instagram.com/nextzenbazar',
    facebook: 'https://facebook.com/nextzenbazar',
    others: [{ label: 'ShareChat', url: 'https://sharechat.com/nextzen' }],
  };
  const ok = await api.put('/admin/settings/contact', body, owner.token);
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.equal(ok.body.whatsapp, '+919876543210');
  assert.equal((await api.put('/admin/settings/contact', body, cust.token)).status, 403);
  const site = await api.get('/site');
  assert.equal(site.status, 200);
  const contact = site.body.contact as Record<string, unknown>;
  assert.equal(contact.instagram, 'https://instagram.com/nextzenbazar');
  assert.equal((contact.others as { label: string }[])[0]!.label, 'ShareChat');
  assert.match(String(site.body.logoUrl), /\/brand\/logo\.png$/);
});

test('AI keys: encrypted at rest, never returned, last 4 only, audit has no key', async () => {
  const KEY = 'sk-ant-test-0123456789abcdWXYZ';
  assert.equal(
    (await api.put('/admin/ai/providers/anthropic', { enabled: true }, owner.token)).status,
    400,
  );
  const r = await api.put(
    '/admin/ai/providers/anthropic',
    { apiKey: KEY, enabled: true, model: 'claude-sonnet-5-5' },
    adm.token,
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.last4, 'WXYZ');
  assert.equal(r.body.enabled, true);
  assert.ok(!JSON.stringify(r.body).includes(KEY));

  const list = await api.get('/admin/ai/providers', owner.token);
  assert.equal((list.body as unknown as unknown[]).length, 10);
  assert.ok(!JSON.stringify(list.body).includes('0123456789'));

  const row = await prisma.integrationSetting.findFirstOrThrow({
    where: { integration: 'ai:anthropic' },
  });
  assert.ok(!row.valueEnc.includes('0123456789'));
  assert.equal((await app.get(AdminAiService).credentials('anthropic'))?.apiKey, KEY);
  const audits = await prisma.auditLog.findMany({ where: { entityType: 'ai_provider' } });
  assert.ok(audits.length > 0 && !JSON.stringify(audits).includes('0123456789'));

  assert.equal(
    (
      await api.put(
        '/admin/ai/providers/custom',
        { apiKey: 'abcdefgh123', enabled: true },
        owner.token,
      )
    ).status,
    400,
  );
  assert.equal((await api.get('/admin/ai/providers', cust.token)).status, 403);
  assert.equal((await api.get('/admin/ai/providers', mgr.token)).status, 403);

  const del = await api.del('/admin/ai/providers/anthropic/key', owner.token);
  assert.equal(del.status, 200);
  assert.equal(del.body.hasKey, false);
  assert.equal(del.body.enabled, false);
});
