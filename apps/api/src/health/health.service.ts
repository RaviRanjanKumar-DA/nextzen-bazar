import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';

export interface CheckResult {
  ok: boolean;
  ms: number;
  error?: string;
}

/** Pings Postgres (via Prisma) and Redis. */
@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async check(): Promise<{ database: CheckResult; redis: CheckResult }> {
    const [database, redis] = await Promise.all([
      this.time(async () => {
        await this.prisma.$queryRaw`select 1`;
      }),
      this.time(async () => {
        const pong = await this.redis.ping();
        if (pong !== 'PONG') throw new Error(`unexpected reply ${pong}`);
      }),
    ]);
    return { database, redis };
  }

  private async time(fn: () => Promise<void>): Promise<CheckResult> {
    const start = performance.now();
    try {
      await fn();
      return { ok: true, ms: Math.round(performance.now() - start) };
    } catch (e) {
      return {
        ok: false,
        ms: Math.round(performance.now() - start),
        error: e instanceof Error ? e.message.split('\n')[0] : String(e),
      };
    }
  }
}
