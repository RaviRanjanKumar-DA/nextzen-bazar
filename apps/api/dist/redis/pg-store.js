"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PgStore = void 0;
const client_1 = require("@prisma/client");
const alive = client_1.Prisma.sql `(key_values.expires_at IS NULL OR key_values.expires_at > timezone('utc', now()))`;
const inSeconds = (s) => client_1.Prisma.sql `timezone('utc', now()) + ${s}::int * interval '1 second'`;
/**
 * The few Redis commands this API uses, kept in Postgres. For small servers without Redis
 * (REDIS_URL=postgres). It works with several processes, because they share the database.
 */
class PgStore {
    db;
    timer;
    constructor(db) {
        this.db = db;
        this.timer = setInterval(() => void this.clean().catch(() => undefined), 10 * 60_000);
        this.timer.unref();
    }
    sql = {
        set: (key, value, mode, seconds, only) => {
            const until = mode === 'EX' ? inSeconds(seconds) : client_1.Prisma.sql `NULL`;
            const keep = mode === 'KEEPTTL';
            return client_1.Prisma.sql `
        INSERT INTO key_values (key, value, expires_at) VALUES (${key}, ${value}, ${until})
        ON CONFLICT (key) DO UPDATE SET value = excluded.value
          ${keep ? client_1.Prisma.empty : client_1.Prisma.sql `, expires_at = excluded.expires_at`}
        ${only === 'NX' ? client_1.Prisma.sql `WHERE NOT ${alive}` : client_1.Prisma.empty}`;
        },
        incr: (key) => client_1.Prisma.sql `
      INSERT INTO key_values (key, value) VALUES (${key}, '1')
      ON CONFLICT (key) DO UPDATE SET
        value = CASE WHEN ${alive} THEN (key_values.value::bigint + 1)::text ELSE '1' END,
        expires_at = CASE WHEN ${alive} THEN key_values.expires_at END
      RETURNING value`,
        expire: (key, seconds) => client_1.Prisma.sql `UPDATE key_values SET expires_at = ${inSeconds(seconds)} WHERE key = ${key} AND ${alive}`,
        del: (keys) => client_1.Prisma.sql `DELETE FROM key_values WHERE key = ANY(${keys})`,
    };
    async get(key) {
        const [r] = await this.db.$queryRaw `
      SELECT value FROM key_values WHERE key = ${key} AND ${alive}`;
        return r?.value ?? null;
    }
    async exists(key) {
        return (await this.get(key)) === null ? 0 : 1;
    }
    async set(...args) {
        return (await this.db.$executeRaw(this.sql.set(...args))) ? 'OK' : null;
    }
    async incr(key) {
        const [r] = await this.db.$queryRaw(this.sql.incr(key));
        return Number(r.value);
    }
    expire(key, seconds) {
        return this.db.$executeRaw(this.sql.expire(key, seconds));
    }
    del(...keys) {
        return this.db.$executeRaw(this.sql.del(keys));
    }
    /** All or nothing, like MULTI … EXEC. */
    multi() {
        const steps = [];
        const chain = {
            set: (...args) => (steps.push(this.sql.set(...args)),
                chain),
            incr: (key) => (steps.push(this.sql.incr(key)), chain),
            expire: (key, seconds) => (steps.push(this.sql.expire(key, seconds)), chain),
            del: (...keys) => (steps.push(this.sql.del(keys)), chain),
            exec: () => this.db.$transaction(steps.map((s) => this.db.$executeRaw(s))),
        };
        return chain;
    }
    /** Only `prefix*`, as the tests use it. */
    async keys(pattern) {
        const rows = await this.db.keyValue.findMany({
            where: { key: { startsWith: pattern.replace(/\*$/, '') } },
            select: { key: true },
        });
        return rows.map((r) => r.key);
    }
    async ping() {
        await this.db.$queryRaw `SELECT 1 FROM key_values LIMIT 1`;
        return 'PONG';
    }
    quit() {
        clearInterval(this.timer);
        return Promise.resolve('OK');
    }
    clean() {
        return this.db.$executeRaw `DELETE FROM key_values WHERE NOT ${alive}`;
    }
}
exports.PgStore = PgStore;
//# sourceMappingURL=pg-store.js.map