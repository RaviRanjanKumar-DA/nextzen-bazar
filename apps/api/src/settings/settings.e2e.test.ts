import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import type { AdminModules, DashboardStats, PublicPage, SiteInfo } from '@nextzen/shared';
import { MaintenanceGuard } from '../access/maintenance.guard';
import { MaintenanceService } from '../access/maintenance.service';
import { PrismaService } from '../prisma/prisma.service';
import { client } from '../test/http';

let app: INestApplication;
let api: ReturnType<typeof client>;
let prisma: PrismaService;
let owner: string;
let cust: string;

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  api = client(app, await app.getUrl());
  prisma = app.get(PrismaService);
  owner = (await api.login(TEST_ADMIN_PHONE)).accessToken;
  cust = (await api.login('9876544001')).accessToken;
});

after(async () => {
  await app?.close();
});

test('pages: public starter drafts, admin saves, customers cannot', async () => {
  const draft = (await api.get('/pages/privacy')).body as unknown as PublicPage;
  assert.equal(draft.isDraft, true);
  assert.match(draft.hi.title, /गोपनीयता/);
  assert.match(draft.en.body, /8851015209/);
  assert.equal((await api.get('/pages/nope')).status, 400);

  const list = (await api.get('/admin/pages', owner)).body as unknown as { slug: string }[];
  assert.equal(list.length, 8);

  const body = {
    hi: { title: 'गोपनीयता नीति', body: 'हम आपकी जानकारी सुरक्षित रखते हैं।' },
    en: { title: 'Privacy policy', body: 'We keep your data safe and never sell it.' },
  };
  assert.equal((await api.put('/admin/pages/privacy', body, cust)).status, 403);
  assert.equal(
    (await api.put('/admin/pages/privacy', { ...body, en: { title: 'P', body: '' } }, owner))
      .status,
    400,
  );
  const saved = await api.put('/admin/pages/privacy', body, owner);
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  const pub = (await api.get('/pages/privacy')).body as unknown as PublicPage;
  assert.equal(pub.isDraft, false);
  assert.equal(pub.en.body, body.en.body);
  assert.ok(pub.updatedAt);
});

test('maintenance: switch on/off with a message; shown in /site; customers blocked, staff not', async () => {
  const on = await api.put(
    '/admin/settings/maintenance',
    { enabled: true, message: { hi: 'जल्द लौटेंगे', en: '' } },
    owner,
  );
  assert.equal(on.status, 200, JSON.stringify(on.body));
  const site = (await api.get('/site')).body as unknown as SiteInfo;
  assert.equal(site.maintenance.enabled, true);
  assert.equal(site.maintenance.message.hi, 'जल्द लौटेंगे');
  assert.match(site.maintenance.message.en, /improving/, 'empty message falls back to default');

  // Open routes still work for customers (login, account, policies).
  assert.equal((await api.get('/auth/me', cust)).status, 200);
  assert.equal((await api.get('/pages/terms')).status, 200);

  // Any other route: customer gets 503 with the message; staff pass.
  const guard = new MaintenanceGuard(app.get(MaintenanceService));
  const ctx = (path: string, roles?: string[]) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ path, user: roles ? { id: 'x', roles, permissions: [] } : undefined }),
      }),
    }) as unknown as ExecutionContext;
  await assert.rejects(
    guard.canActivate(ctx('/v1/catalog/products', ['customer'])),
    (
      e: Error & {
        getStatus(): number;
        getResponse(): { details: { maintenance: boolean } };
      },
    ) => e.getStatus() === 503 && e.getResponse().details.maintenance === true,
  );
  await assert.rejects(guard.canActivate(ctx('/v1/catalog/products')));
  assert.equal(await guard.canActivate(ctx('/v1/catalog/products', ['manager'])), true);
  assert.equal(await guard.canActivate(ctx('/v1/auth/otp/request')), true);

  await api.put(
    '/admin/settings/maintenance',
    { enabled: false, message: { hi: '', en: '' } },
    owner,
  );
  assert.equal(((await api.get('/site')).body as unknown as SiteInfo).maintenance.enabled, false);
  assert.equal(await guard.canActivate(ctx('/v1/catalog/products', ['customer'])), true);
  assert.equal(
    (await api.put('/admin/settings/maintenance', { enabled: true, message: {} }, cust)).status,
    403,
  );
  assert.equal(
    await prisma.auditLog.count({ where: { action: { startsWith: 'settings.maintenance.' } } }),
    2,
  );
});

test('modules by city: city switch beats the all-cities default; /site shows live cities', async () => {
  const m = (await api.get('/admin/modules', owner)).body as unknown as AdminModules;
  const city = m.cities.find((c) => c.slug === 'bettiah')!;
  assert.ok(city.isActive);
  let site = (await api.get('/site')).body as unknown as SiteInfo;
  assert.deepEqual(site.cities.find((c) => c.slug === 'bettiah')?.modules, [
    'shop',
    'home_services',
  ]);

  // Turn health on for Bettiah only.
  const r = await api.put(
    '/admin/modules',
    { module: 'health', cityId: city.id, enabled: true },
    owner,
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
  // All-cities default for travel on → applies where the city has no own switch… Bettiah has one (off).
  await api.put('/admin/modules', { module: 'travel', cityId: null, enabled: true }, owner);
  site = (await api.get('/site')).body as unknown as SiteInfo;
  assert.deepEqual(site.cities.find((c) => c.slug === 'bettiah')?.modules, [
    'shop',
    'home_services',
    'health',
  ]);

  // Make another city live: it gets the defaults (travel).
  const other = m.cities.find((c) => !c.isActive)!;
  assert.equal(
    (await api.patch(`/admin/cities/${other.id}`, { isActive: true }, owner)).status,
    200,
  );
  site = (await api.get('/site')).body as unknown as SiteInfo;
  assert.deepEqual(site.cities.find((c) => c.slug === other.slug)?.modules, ['travel']);

  assert.equal(
    (await api.put('/admin/modules', { module: 'nope', cityId: null, enabled: true }, owner))
      .status,
    400,
  );
  assert.equal((await api.get('/admin/modules', cust)).status, 403);
  // Clean up for other tests.
  await api.patch(`/admin/cities/${other.id}`, { isActive: false }, owner);
  await api.put('/admin/modules', { module: 'travel', cityId: null, enabled: false }, owner);
  await api.put('/admin/modules', { module: 'health', cityId: city.id, enabled: false }, owner);
});

test("dashboard: today's numbers and staff without 2-step", async () => {
  const r = await api.get('/admin/dashboard', owner);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const d = r.body as unknown as DashboardStats;
  assert.ok(d.today.newUsers >= 2);
  assert.ok(d.today.logins >= 2);
  assert.match(d.today.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(d.users.staff >= 1);
  assert.ok(d.staffWithout2fa.some((u) => u.roles.includes('super_admin')));
  assert.equal(d.maintenance, false);
  assert.ok(d.recent.length > 0);
  assert.equal((await api.get('/admin/dashboard', cust)).status, 403);
});

test('legal & grievance details, support-hours schedule, new pages', async () => {
  let site = (await api.get('/site')).body as unknown as SiteInfo;
  assert.equal(site.legal.businessType, 'Sole proprietorship');
  assert.equal(site.legal.grievance.designation, 'Grievance Officer');
  assert.match(site.legal.grievance.phone, /^\+91/);

  const bad = await api.put('/admin/settings/legal', { gstin: 'ABC' }, owner);
  assert.equal(bad.status, 400);
  assert.equal((await api.put('/admin/settings/legal', {}, cust)).status, 403);
  const saved = await api.put(
    '/admin/settings/legal',
    {
      legalName: 'Ravi Kumar',
      address: 'Boring Road, Patna 800001',
      gstin: '10abcde1234f1z5',
      grievance: { name: 'Ravi Kumar', email: 'grievance@example.in', phone: '9876543210' },
    },
    owner,
  );
  assert.equal(saved.status, 200, JSON.stringify(saved.body));
  site = (await api.get('/site')).body as unknown as SiteInfo;
  assert.equal(site.legal.gstin, '10ABCDE1234F1Z5');
  assert.equal(site.legal.address, 'Boring Road, Patna 800001');
  assert.equal(site.legal.grievance.designation, 'Grievance Officer', 'blank keeps default');
  assert.equal(site.legal.grievance.phone, '+919876543210');

  const c = await api.put(
    '/admin/settings/contact',
    { schedule: { days: [1, 2, 3, 4, 5, 6], open: '09:00', close: '19:00' } },
    owner,
  );
  assert.equal(c.status, 200, JSON.stringify(c.body));
  site = (await api.get('/site')).body as unknown as SiteInfo;
  assert.deepEqual(site.contact.schedule, {
    days: [1, 2, 3, 4, 5, 6],
    open: '09:00',
    close: '19:00',
  });
  assert.equal(
    (
      await api.put(
        '/admin/settings/contact',
        { schedule: { days: [1], open: '9', close: '18:00' } },
        owner,
      )
    ).status,
    400,
  );

  for (const slug of ['grievance', 'disclaimer']) {
    const p = (await api.get(`/pages/${slug}`)).body as unknown as PublicPage;
    assert.equal(p.isDraft, true, slug);
    assert.ok(p.hi.title && p.en.body.length > 50, slug);
  }
});
