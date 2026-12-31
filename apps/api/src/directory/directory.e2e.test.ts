import { resetTestDb } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import type {
  DirectoryCity,
  DirectoryDetail,
  DirectoryResults,
  DirectorySummary,
} from '@nextzen/shared';
import { PrismaService } from '../prisma/prisma.service';
import { client } from '../test/http';
import { importDirectory } from './import';
import { searchTokens } from './search-text';

let app: INestApplication;
let api: ReturnType<typeof client>;
let prisma: PrismaService;

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  api = client(app, await app.getUrl());
  prisma = app.get(PrismaService);
  await importDirectory(prisma);
});

after(async () => {
  await app?.close();
});

const search = async (city: string, params: Record<string, string>) => {
  const r = await api.get(`/directory/${city}/listings?${new URLSearchParams(params)}`);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body as unknown as DirectoryResults;
};

test('search words: filler and city names are dropped, Hindi spellings are unified', () => {
  assert.deepEqual(searchTokens('dawa ki dukan near me, Bettiah'), ['dawa']);
  assert.deepEqual(searchTokens('shop'), ['shop']);
  assert.deepEqual(searchTokens('मीना बाज़ार'), searchTokens('मीना बाजार'));
});

test('cities and summary: counts match the published listings', async () => {
  const cities = (await api.get('/directory')).body as unknown as DirectoryCity[];
  assert.deepEqual(
    cities.map((c) => c.slug),
    ['bettiah', 'motihari'],
  );
  for (const c of cities) {
    const s = (await api.get(`/directory/${c.slug}`)).body as unknown as DirectorySummary;
    assert.equal(s.total, c.total);
    assert.equal(
      s.categories.reduce((n, x) => n + x.count, 0),
      c.total,
    );
    assert.ok(s.areas.length > 5);
  }
  assert.equal((await api.get('/directory/nowhere')).status, 404);
});

test('every listing keeps its source and licence, and phones are valid or empty', async () => {
  const rows = await prisma.directoryListing.findMany();
  assert.ok(rows.length > 1000);
  for (const r of rows) {
    assert.ok(r.source && r.sourceId && r.provider && r.license, r.name);
    assert.ok(r.phone === null || /^\+91[6-9]\d{9}$/.test(r.phone), `${r.name}: ${r.phone}`);
  }
});

test('search in English, Hinglish and Hindi finds the same category', async () => {
  for (const q of ['medicine', 'dawa ki dukan', 'दवा']) {
    const r = await search('motihari', { q });
    assert.ok(r.total > 0, q);
    assert.equal(r.fuzzy, false);
    assert.ok(
      r.items.some((i) => i.category.slug === 'medical-shops'),
      q,
    );
  }
});

test('what a kind of place sells is searchable: product words find the right shops', async () => {
  for (const [q, slug] of [
    ['atta', 'grocery'],
    ['सीमेंट', 'hardware-building'],
    ['saree', 'clothing'],
    ['x ray', 'labs'],
  ] as const) {
    const r = await search('motihari', { q });
    assert.equal(r.fuzzy, false, q);
    assert.ok(
      r.items.some((i) => i.category.slug === slug),
      q,
    );
  }
});

test('a misspelt word falls back to close spellings; nonsense finds nothing', async () => {
  const r = await search('bettiah', { q: 'jwelers' });
  assert.ok(r.total > 0);
  assert.equal(r.fuzzy, true);
  assert.equal((await search('bettiah', { q: 'zzqxv' })).total, 0);
  assert.equal((await search('bettiah', { q: '%' })).fuzzy, false);
});

test('filters, paging and nearest-first', async () => {
  const p1 = await search('motihari', { category: 'schools' });
  const p2 = await search('motihari', { category: 'schools', page: '2' });
  assert.ok(p1.items.every((i) => i.category.slug === 'schools'));
  assert.equal(p1.pages, Math.ceil(p1.total / 24));
  assert.ok(!p2.items.some((i) => p1.items.some((j) => j.id === i.id)));

  const area = await search('bettiah', { area: 'Supriya Road' });
  assert.ok(area.total && area.items.every((i) => i.areaEn === 'Supriya Road'));

  const near = await search('bettiah', { category: 'banks-atm', near: '26.803,84.503' });
  const d = near.items.map((i) => i.distanceKm!);
  assert.deepEqual(
    d,
    [...d].sort((a, b) => a - b),
  );
  assert.equal((await api.get('/directory/bettiah/listings?near=abc')).status, 400);
  assert.equal((await api.get('/directory/bettiah/listings?page=0')).status, 400);
});

test('hidden and unsure listings are never public, and a re-import keeps them hidden', async () => {
  const review = await prisma.directoryListing.findFirstOrThrow({
    where: { status: 'review', city: { slug: 'bettiah' } },
  });
  assert.equal((await api.get(`/directory/bettiah/listings/${review.id}`)).status, 404);

  const { items } = await search('bettiah', { category: 'hotels' });
  const id = items[0]!.id;
  const path = `/directory/bettiah/listings/${id}`;
  const shown = (await api.get(path)).body as unknown as DirectoryDetail;
  assert.ok(['overture', 'osm'].includes(shown.source.dataset));
  assert.ok(await prisma.directoryListing.count({ where: { source: 'osm', license: 'ODbL-1.0' } }));
  assert.equal((await api.get(`/directory/motihari/listings/${id}`)).status, 404);

  const before = await prisma.directoryListing.count();
  await prisma.directoryListing.update({ where: { id }, data: { status: 'hidden' } });
  await importDirectory(prisma);
  assert.equal(await prisma.directoryListing.count(), before);
  assert.equal((await api.get(path)).status, 404);
});
