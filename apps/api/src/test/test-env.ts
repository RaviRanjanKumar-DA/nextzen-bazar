/**
 * Test environment: points the API at the dedicated `nextzen_test` database and Redis DB 15,
 * so tests never touch development data. Import this FIRST in every test file.
 */
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';
import { loadEnv } from '../config/env';
import { seed } from '../db/seed';

loadEnv(); // loads root .env into process.env
const testDb = process.env.DATABASE_URL_TEST;
if (!testDb || !new URL(testDb).pathname.endsWith('/nextzen_test')) {
  throw new Error('DATABASE_URL_TEST must point at the nextzen_test database');
}
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = testDb;
const inPostgres = process.env.REDIS_URL === 'postgres'; // the whole suite can run without Redis
if (!inPostgres)
  process.env.REDIS_URL = (process.env.REDIS_URL ?? '').replace(/\/\d+$/, '') + '/15';
process.env.SMS_PROVIDER = 'mock';
process.env.GOOGLE_CLIENT_ID = '';
process.env.STORAGE_PROVIDER = 'local';
process.env.UPLOAD_DIR = resolve(tmpdir(), 'nextzen-test-uploads');

export const TEST_ADMIN_PHONE = '+919999900001';
export const TEST_ADMIN_PASSWORD = 'Test-Owner-Pass-1';

/** Wipes the test DB, applies all migrations, seeds it, and empties test Redis. */
export async function resetTestDb(): Promise<void> {
  const prisma = new PrismaClient({ datasourceUrl: testDb });
  try {
    await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS public CASCADE');
    await prisma.$executeRawUnsafe('CREATE SCHEMA public');
    const apiDir = resolve(__dirname, '../..');
    execFileSync(
      process.execPath,
      [resolve(apiDir, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'],
      {
        cwd: apiDir,
        env: { ...process.env, DATABASE_URL: testDb },
        stdio: 'pipe',
      },
    );
    await seed(prisma, TEST_ADMIN_PHONE, TEST_ADMIN_PASSWORD);
  } finally {
    await prisma.$disconnect();
  }
  if (inPostgres) return;
  const redis = new Redis(process.env.REDIS_URL!);
  await redis.flushdb();
  await redis.quit();
}
