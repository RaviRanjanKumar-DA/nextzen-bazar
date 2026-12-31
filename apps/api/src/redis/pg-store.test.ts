import { resetTestDb } from '../test/test-env';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import { PgStore } from './pg-store';

const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
const store = new PgStore(prisma);
const past = (key: string) =>
  prisma.keyValue.update({ where: { key }, data: { expiresAt: new Date(Date.now() - 1000) } });
const secondsLeft = async (key: string) => {
  const r = await prisma.keyValue.findUniqueOrThrow({ where: { key } });
  return r.expiresAt && Math.round((r.expiresAt.getTime() - Date.now()) / 1000);
};
before(resetTestDb);
after(async () => {
  await store.quit();
  await prisma.$disconnect();
});

test('values end by themselves', async () => {
  assert.equal(await store.set('a', '1', 'EX', 60), 'OK');
  assert.deepEqual([await store.get('a'), await store.exists('a')], ['1', 1]);
  assert.ok(Math.abs((await secondsLeft('a'))! - 60) <= 2);
  await store.set('a', '2', 'KEEPTTL');
  assert.ok(Math.abs((await secondsLeft('a'))! - 60) <= 2);
  await past('a');
  assert.deepEqual([await store.get('a'), await store.exists('a')], [null, 0]);
  assert.equal(await store.expire('a', 10), 0, 'an ended value does not come back');
});

test('NX: only the first one gets it, also when many try at once', async () => {
  const all = await Promise.all(
    Array.from({ length: 8 }, () => store.set('n', '1', 'EX', 9, 'NX')),
  );
  assert.equal(all.filter((r) => r === 'OK').length, 1);
  await past('n');
  assert.equal(await store.set('n', '1', 'EX', 9, 'NX'), 'OK');
});

test('counting is exact, keeps its end, and starts again after it', async () => {
  const n = await Promise.all(Array.from({ length: 10 }, () => store.incr('c')));
  assert.deepEqual(
    n.sort((x, y) => x - y),
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  );
  await store.expire('c', 60);
  assert.equal(await store.incr('c'), 11);
  assert.ok((await secondsLeft('c'))! > 50);
  await past('c');
  assert.equal(await store.incr('c'), 1);
  assert.equal(await secondsLeft('c'), null);
});

test('several steps together, delete and list', async () => {
  await store.multi().set('m:1', 'x', 'EX', 60).incr('m:2').expire('m:2', 60).del('c').exec();
  assert.deepEqual((await store.keys('m:*')).sort(), ['m:1', 'm:2']);
  assert.equal(await store.get('c'), null);
  assert.equal(await store.del('m:1', 'm:2', 'm:3'), 2);
});
