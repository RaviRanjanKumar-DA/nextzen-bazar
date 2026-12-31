"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TEST_ADMIN_PASSWORD = exports.TEST_ADMIN_PHONE = void 0;
exports.resetTestDb = resetTestDb;
/**
 * Test environment: points the API at the dedicated `nextzen_test` database and Redis DB 15,
 * so tests never touch development data. Import this FIRST in every test file.
 */
const node_child_process_1 = require("node:child_process");
const node_os_1 = require("node:os");
const node_path_1 = require("node:path");
const client_1 = require("@prisma/client");
const ioredis_1 = __importDefault(require("ioredis"));
const env_1 = require("../config/env");
const seed_1 = require("../db/seed");
(0, env_1.loadEnv)(); // loads root .env into process.env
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
process.env.UPLOAD_DIR = (0, node_path_1.resolve)((0, node_os_1.tmpdir)(), 'nextzen-test-uploads');
exports.TEST_ADMIN_PHONE = '+919999900001';
exports.TEST_ADMIN_PASSWORD = 'Test-Owner-Pass-1';
/** Wipes the test DB, applies all migrations, seeds it, and empties test Redis. */
async function resetTestDb() {
    const prisma = new client_1.PrismaClient({ datasourceUrl: testDb });
    try {
        await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS public CASCADE');
        await prisma.$executeRawUnsafe('CREATE SCHEMA public');
        const apiDir = (0, node_path_1.resolve)(__dirname, '../..');
        (0, node_child_process_1.execFileSync)(process.execPath, [(0, node_path_1.resolve)(apiDir, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy'], {
            cwd: apiDir,
            env: { ...process.env, DATABASE_URL: testDb },
            stdio: 'pipe',
        });
        await (0, seed_1.seed)(prisma, exports.TEST_ADMIN_PHONE, exports.TEST_ADMIN_PASSWORD);
    }
    finally {
        await prisma.$disconnect();
    }
    if (inPostgres)
        return;
    const redis = new ioredis_1.default(process.env.REDIS_URL);
    await redis.flushdb();
    await redis.quit();
}
//# sourceMappingURL=test-env.js.map