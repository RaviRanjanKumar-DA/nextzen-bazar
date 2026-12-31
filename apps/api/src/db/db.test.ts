/**
 * Database tests — run against the separate `nextzen_test` database, which is reset
 * (all migrations re-applied) and seeded at the start, so dev data is never touched.
 */
import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { Prisma, PrismaClient } from '@prisma/client';
import { seed } from './seed';

const prisma = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
const ADMIN = TEST_ADMIN_PHONE;

before(async () => {
  await resetTestDb();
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

test('nine system roles; admin has every permission; customer cannot approve KYC', async () => {
  const roles = await prisma.role.findMany({
    include: { permissions: { include: { permission: true } } },
  });
  assert.deepEqual(roles.map((r) => r.key).sort(), [
    'admin',
    'agent',
    'customer',
    'executive',
    'manager',
    'service_provider',
    'super_admin',
    'support',
    'vendor',
  ]);
  const total = await prisma.permission.count();
  const admin = roles.find((r) => r.key === 'admin')!;
  assert.equal(admin.permissions.length, total);
  const customer = roles.find((r) => r.key === 'customer')!;
  assert.ok(!customer.permissions.some((p) => p.permission.key === 'kyc.approve'));
});

test('re-running the seed never resets permissions an admin changed', async () => {
  const mgr = await prisma.role.findUniqueOrThrow({ where: { key: 'manager' } });
  const audit = await prisma.permission.findUniqueOrThrow({ where: { key: 'audit.read' } });
  await prisma.rolePermission.delete({
    where: { roleId_permissionId: { roleId: mgr.id, permissionId: audit.id } },
  });
  await seed(prisma, ADMIN);
  const still = await prisma.rolePermission.findUnique({
    where: { roleId_permissionId: { roleId: mgr.id, permissionId: audit.id } },
  });
  assert.equal(still, null);
});

test('seeded owner has super_admin + admin + customer roles and an empty wallet', async () => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { phone: ADMIN },
    include: { roles: { include: { role: true } }, wallet: true, identities: true },
  });
  assert.deepEqual(user.roles.map((r) => r.role.key).sort(), ['admin', 'customer', 'super_admin']);
  assert.equal(user.wallet?.balancePaise, 0);
  assert.equal(user.identities[0]?.provider, 'phone');
});

test('launch: only Bettiah and Motihari live, with shop + home_services on', async () => {
  const live = await prisma.city.findMany({
    where: { isActive: true },
    include: { featureFlags: true },
    orderBy: { slug: 'asc' },
  });
  assert.deepEqual(
    live.map((c) => c.nameHi),
    ['बेतिया', 'मोतिहारी'],
  );
  for (const city of live) {
    const on = city.featureFlags
      .filter((f) => f.enabled)
      .map((f) => f.module)
      .sort();
    assert.deepEqual(on, ['home_services', 'shop']);
  }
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
