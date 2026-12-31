import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import type {
  AdminListingView,
  DirectoryResults,
  OwnListingOptions,
  OwnListingView,
  Paged,
} from '@nextzen/shared';
import { PrismaService } from '../prisma/prisma.service';
import { client } from '../test/http';
import { importDirectory } from './import';

let app: INestApplication;
let api: ReturnType<typeof client>;
let prisma: PrismaService;
let admin: string;
let owner: string;
let other: string;

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  api = client(app, await app.getUrl());
  prisma = app.get(PrismaService);
  await importDirectory(prisma);
  admin = (await api.login(TEST_ADMIN_PHONE)).accessToken;
  owner = (await api.login('9876544101')).accessToken;
  other = (await api.login('9876544102')).accessToken;
});
after(async () => {
  await app?.close();
});

const form = {
  name: 'Quixotic Kirana Bhandar',
  city: 'bettiah',
  category: 'grocery',
  area: 'Lal Bazar',
  address: 'Near the clock tower, Lal Bazar',
  pincode: '845438',
  phone: '98765 44101',
  confirmed: true,
};
const add = async (b: object = {}, token = owner) => {
  await api.clearLimits();
  return api.post('/my/listings', { ...form, ...b }, token);
};
const found = async (q = 'quixotic') =>
  (await api.get(`/directory/bettiah/listings?q=${q}`)).body as unknown as DirectoryResults;
const queue = async (query = '') =>
  (await api.get(`/admin/directory?${query}`, admin)).body as unknown as Paged<AdminListingView>;
const decide = (l: { id: string; updatedAt: string }, b: object, token = admin) =>
  api.post(`/admin/directory/${l.id}/status`, { ...b, seen: l.updatedAt }, token);

test('form needs login, real choices and the public-phone confirmation', async () => {
  assert.equal((await api.post('/my/listings', form)).status, 401);
  assert.equal((await add({ confirmed: false })).status, 400);
  assert.equal((await add({ phone: '12345' })).status, 400);
  assert.equal((await add({ category: 'nope' })).status, 400);
  assert.equal((await add({ city: 'gaya' })).status, 400);
  const o = (await api.get('/my/listings/options', owner)).body as unknown as OwnListingOptions;
  assert.deepEqual(
    o.cities.map((c) => c.slug),
    ['bettiah', 'motihari'],
  );
  assert.ok(o.categories.length > 30 && o.cities[0]!.areas.length > 5);
});

test('add → waiting and not public → approved → public; no vendor role is given', async () => {
  const r = await add();
  assert.equal(r.status, 201, JSON.stringify(r.body));
  const mine = r.body as unknown as OwnListingView;
  assert.equal(mine.status, 'pending');
  assert.equal(mine.phone, '+919876544101');
  assert.equal(mine.areaHi, 'लाल बाज़ार');
  assert.equal((await found()).total, 0);
  assert.equal((await api.get(`/directory/bettiah/listings/${mine.id}`)).status, 404);

  assert.equal((await api.get('/admin/directory', owner)).status, 403);
  const [waiting] = (await queue()).items;
  assert.equal(waiting!.id, mine.id);
  assert.equal(waiting!.submittedBy?.phone, '+919876544101');
  assert.equal((await decide(waiting!, { status: 'published' }, owner)).status, 403);
  assert.equal((await decide(waiting!, { status: 'published' })).status, 200);

  const pub = await found();
  assert.equal(pub.total, 1);
  assert.equal(pub.items[0]!.lat, null);
  // A listing without a location is still found, after the ones with a distance.
  const near = await api.get('/directory/bettiah/listings?q=quixotic&near=26.803,84.503');
  assert.equal((near.body as unknown as DirectoryResults).items[0]!.distanceKm, null);
  const me = (await api.get('/auth/me', owner)).body as unknown as { roles: string[] };
  assert.ok(!me.roles.includes('vendor'));
});

test('an edit goes back for approval, and staff cannot approve a version they have not seen', async () => {
  const [mine] = (await api.get('/my/listings', owner)).body as unknown as OwnListingView[];
  const [before] = (await queue('status=published&q=quixotic')).items;
  assert.equal((await api.put(`/my/listings/${mine!.id}`, form, other)).status, 404);
  const edit = await api.put(`/my/listings/${mine!.id}`, { ...form, name: 'Quixotic Mart' }, owner);
  assert.equal(edit.status, 200, JSON.stringify(edit.body));
  assert.equal((await found()).total, 0);
  assert.equal((await decide(before!, { status: 'published' })).status, 409);

  const [now] = (await queue()).items;
  assert.equal((await decide(now!, { status: 'rejected' })).status, 400, 'reason needed');
  assert.equal(
    (await decide(now!, { status: 'rejected', reason: 'Address is not clear' })).status,
    200,
  );
  const [seen] = (await api.get('/my/listings', owner)).body as unknown as OwnListingView[];
  assert.equal(seen!.status, 'rejected');
  assert.equal(seen!.statusReason, 'Address is not clear');
});

test('staff see possible duplicates and can hide the older entry', async () => {
  const known = await prisma.directoryListing.findFirstOrThrow({
    where: {
      source: 'overture',
      status: 'published',
      phone: { not: null },
      city: { slug: 'bettiah' },
    },
  });
  await add({ name: known.name, phone: known.phone });
  const row = (await queue()).items.find((i) => i.name === known.name)!;
  const dup = row.similar.find((s) => s.id === known.id)!;
  assert.ok(dup);
  assert.equal((await decide(dup, { status: 'hidden', reason: 'Owner added it' })).status, 200);
  assert.equal((await api.get(`/directory/bettiah/listings/${known.id}`)).status, 404);
});

test('import keeps owner listings and staff approvals of unsure places', async () => {
  const [unsure] = (await queue('status=review&city=bettiah')).items;
  await decide(unsure!, { status: 'published' });
  const owned = await prisma.directoryListing.count({ where: { source: 'owner' } });
  await importDirectory(prisma);
  assert.equal(await prisma.directoryListing.count({ where: { source: 'owner' } }), owned);
  assert.equal((await api.get(`/directory/bettiah/listings/${unsure!.id}`)).status, 200);
});

test('five listings at most; owners delete only their own; hidden ones cannot be edited', async () => {
  const ids: string[] = [];
  for (let i = 0; i < 5; i++) {
    const r = await add({ name: `Test shop ${i}` }, other);
    assert.equal(r.status, 201);
    ids.push((r.body as unknown as OwnListingView).id);
  }
  assert.equal((await add({ name: 'One more shop' }, other)).status, 400);
  const row = (await queue('q=test')).items.find((i) => i.id === ids[0])!;
  await decide(row, { status: 'hidden', reason: 'Fake shop' });
  assert.equal((await api.put(`/my/listings/${ids[0]}`, form, other)).status, 403);
  assert.equal((await api.del(`/my/listings/${ids[1]}`, owner)).status, 404);
  assert.equal((await api.del(`/my/listings/${ids[1]}`, other)).status, 204);
  const log = await prisma.auditLog.count({ where: { entityType: 'directory_listing' } });
  assert.ok(log >= 10);
});
