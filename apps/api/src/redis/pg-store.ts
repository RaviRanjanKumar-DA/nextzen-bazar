import { Prisma, type PrismaClient } from '@prisma/client';

type Mode = 'EX' | 'KEEPTTL';
const alive = Prisma.sql`(key_values.expires_at IS NULL OR key_values.expires_at > timezone('utc', now()))`;
const inSeconds = (s: number) =>
  Prisma.sql`timezone('utc', now()) + ${s}::int * interval '1 second'`;

/**
 * The few Redis commands this API uses, kept in Postgres. For small servers without Redis
 * (REDIS_URL=postgres). It works with several processes, because they share the database.
 */
export class PgStore {
  private readonly timer: NodeJS.Timeout;

  constructor(private readonly db: PrismaClient) {
    this.timer = setInterval(() => void this.clean().catch(() => undefined), 10 * 60_000);
    this.timer.unref();
  }

  private readonly sql = {
    set: (key: string, value: string, mode?: Mode, seconds?: number, only?: 'NX') => {
      const until = mode === 'EX' ? inSeconds(seconds!) : Prisma.sql`NULL`;
      const keep = mode === 'KEEPTTL';
      return Prisma.sql`
        INSERT INTO key_values (key, value, expires_at) VALUES (${key}, ${value}, ${until})
        ON CONFLICT (key) DO UPDATE SET value = excluded.value
          ${keep ? Prisma.empty : Prisma.sql`, expires_at = excluded.expires_at`}
        ${only === 'NX' ? Prisma.sql`WHERE NOT ${alive}` : Prisma.empty}`;
    },
    incr: (key: string) => Prisma.sql`
      INSERT INTO key_values (key, value) VALUES (${key}, '1')
      ON CONFLICT (key) DO UPDATE SET
        value = CASE WHEN ${alive} THEN (key_values.value::bigint + 1)::text ELSE '1' END,
        expires_at = CASE WHEN ${alive} THEN key_values.expires_at END
      RETURNING value`,
    expire: (key: string, seconds: number) =>
      Prisma.sql`UPDATE key_values SET expires_at = ${inSeconds(seconds)} WHERE key = ${key} AND ${alive}`,
    del: (keys: string[]) => Prisma.sql`DELETE FROM key_values WHERE key = ANY(${keys})`,
  };

  async get(key: string): Promise<string | null> {
    const [r] = await this.db.$queryRaw<{ value: string }[]>`
      SELECT value FROM key_values WHERE key = ${key} AND ${alive}`;
    return r?.value ?? null;
  }

  async exists(key: string): Promise<number> {
    return (await this.get(key)) === null ? 0 : 1;
  }

  async set(...args: Parameters<PgStore['sql']['set']>): Promise<'OK' | null> {
    return (await this.db.$executeRaw(this.sql.set(...args))) ? 'OK' : null;
  }

  async incr(key: string): Promise<number> {
    const [r] = await this.db.$queryRaw<{ value: string }[]>(this.sql.incr(key));
    return Number(r!.value);
  }

  expire(key: string, seconds: number): Promise<number> {
    return this.db.$executeRaw(this.sql.expire(key, seconds));
  }

  del(...keys: string[]): Promise<number> {
    return this.db.$executeRaw(this.sql.del(keys));
  }

  /** All or nothing, like MULTI … EXEC. */
  multi() {
    const steps: Prisma.Sql[] = [];
    const chain = {
      set: (...args: Parameters<PgStore['sql']['set']>) => (
        steps.push(this.sql.set(...args)),
        chain
      ),
      incr: (key: string) => (steps.push(this.sql.incr(key)), chain),
      expire: (key: string, seconds: number) => (steps.push(this.sql.expire(key, seconds)), chain),
      del: (...keys: string[]) => (steps.push(this.sql.del(keys)), chain),
      exec: () => this.db.$transaction(steps.map((s) => this.db.$executeRaw(s))),
    };
    return chain;
  }

  /** Only `prefix*`, as the tests use it. */
  async keys(pattern: string): Promise<string[]> {
    const rows = await this.db.keyValue.findMany({
      where: { key: { startsWith: pattern.replace(/\*$/, '') } },
      select: { key: true },
    });
    return rows.map((r) => r.key);
  }

  async ping(): Promise<'PONG'> {
    await this.db.$queryRaw`SELECT 1 FROM key_values LIMIT 1`;
    return 'PONG';
  }

  quit(): Promise<'OK'> {
    clearInterval(this.timer);
    return Promise.resolve('OK');
  }

  private clean(): Promise<number> {
    return this.db.$executeRaw`DELETE FROM key_values WHERE NOT ${alive}`;
  }
}
