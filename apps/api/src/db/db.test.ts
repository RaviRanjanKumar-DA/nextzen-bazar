/**
 * Database tests — run against the separate `nextzen_test` database, which is reset
 * (all migrations re-applied) and seeded at the start, so dev data is never touched.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { Prisma, PrismaClient } from '@prisma/client';
import { loadEnv } from '../config/env';
import { seed } from './seed';

loadEnv();
const url = process.env.DATABASE_URL_TEST;
if (!url) throw new Error('DATABASE_URL_TEST missing');
const prisma = new PrismaClient({ datasourceUrl: url });
const ADMIN = '+919999900001';

before(async () => {
  // Safety: only ever wipe the dedicated test database.
  if (!new URL(url).pathname.endsWith('/nextzen_test')) throw new Error(`Refusing to wipe ${url}`);
  await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS public CASCADE');
  await prisma.$executeRawUnsafe('CREATE SCHEMA public');
  const apiDir = resolve(__dirname, '../..');
  execFileSync(
    process.execPath,
    [resolve(apiDir, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'],
    { cwd: apiDir, env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' },
  );
  await seed(prisma, ADMIN);
});

after(async () => {
  await prisma.$disconnect();
});

test('extensions installed by migration', async () => {
  const rows = await prisma.$queryRaw<{ extname: string }[]>`
    select extname from pg_extension where extname in ('vector','pg_trgm','citext','pgcrypto') order by extname`;
  assert.deepEqual(
    rows.map((r) => r.extname),
    ['citext', 'pg_trgm', 'pgcrypto', 'vector'],
  );
});

test('six system roles; admin has every permission; customer cannot approve KYC', async () => {
  const roles = await prisma.role.findMany({
    include: { permissions: { include: { permission: true } } },
  });
  assert.deepEqual(roles.map((r) => r.key).sort(), [
    'admin',
    'agent',
    'customer',
    'service_provider',
    'support',
    'vendor',
  ]);
  const total = await prisma.permission.count();
  const admin = roles.find((r) => r.key === 'admin')!;
  assert.equal(admin.permissions.length, total);
  const customer = roles.find((r) => r.key === 'customer')!;
  assert.ok(!customer.permissions.some((p) => p.permission.key === 'kyc.approve'));
});

test('seeded admin has admin + customer roles and an empty wallet', async () => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { phone: ADMIN },
    include: { roles: { include: { role: true } }, wallet: true, identities: true },
  });
  assert.deepEqual(user.roles.map((r) => r.role.key).sort(), ['admin', 'customer']);
  assert.equal(user.wallet?.balancePaise, 0);
  assert.equal(user.identities[0]?.provider, 'phone');
});

test('Bihar pilot: Patna active with only shop + home_services on', async () => {
  const patna = await prisma.city.findUniqueOrThrow({
    where: { slug: 'patna' },
    include: { featureFlags: true },
  });
  assert.equal(patna.isActive, true);
  assert.equal(patna.nameHi, 'पटना');
  const on = patna.featureFlags
    .filter((f) => f.enabled)
    .map((f) => f.module)
    .sort();
  assert.deepEqual(on, ['home_services', 'shop']);
  assert.equal(await prisma.featureFlag.count({ where: { cityId: null, enabled: true } }), 0);
});

test('seed is idempotent (running twice changes nothing)', async () => {
  const before = await prisma.featureFlag.count();
  await seed(prisma, ADMIN);
  assert.equal(await prisma.featureFlag.count(), before);
  assert.equal(await prisma.user.count(), 1);
});

test('wallet rules enforced by the database', async () => {
  const wallet = await prisma.wallet.findFirstOrThrow();
  // negative balance rejected
  await assert.rejects(
    prisma.wallet.update({ where: { id: wallet.id }, data: { balancePaise: -1 } }),
    /wallets_balance_non_negative/,
  );
  // zero / negative ledger amount rejected
  await assert.rejects(
    prisma.walletTransaction.create({
      data: {
        walletId: wallet.id,
        type: 'credit',
        reason: 'adjustment',
        amountPaise: 0,
        balanceAfterPaise: 0,
        idempotencyKey: 'test-zero',
      },
    }),
    /wallet_txn_amount_positive/,
  );
  // duplicate idempotency key rejected
  const data = {
    walletId: wallet.id,
    type: 'credit' as const,
    reason: 'cashback' as const,
    amountPaise: 500,
    balanceAfterPaise: 500,
    idempotencyKey: 'test-dup',
  };
  await prisma.walletTransaction.create({ data });
  await assert.rejects(prisma.walletTransaction.create({ data }), (e: unknown) => {
    return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
  });
});

test('email is case-insensitive unique (citext)', async () => {
  await prisma.user.create({ data: { email: 'Test@Example.com' } });
  await assert.rejects(prisma.user.create({ data: { email: 'test@example.COM' } }));
});

test('audit log rows cannot be updated or deleted', async () => {
  const log = await prisma.auditLog.create({ data: { action: 'test.action', entityType: 'test' } });
  await assert.rejects(
    prisma.auditLog.update({ where: { id: log.id }, data: { action: 'changed' } }),
    /append-only/,
  );
  await assert.rejects(prisma.auditLog.delete({ where: { id: log.id } }), /append-only/);
});
