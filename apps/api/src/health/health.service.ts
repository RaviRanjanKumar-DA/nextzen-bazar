import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';

export interface CheckResult {
  ok: boolean;
  ms: number;
  error?: string;
}

/** Pings Postgres (via Prisma) and Redis. */
@Injectable()
export class HealthService implements OnModuleDestroy {
  private readonly redis: Redis;

  constructor(
    @Inject(ENV) env: Env,
    private readonly prisma: PrismaService,
  ) {
    this.redis = new Redis(env.REDIS_URL, {
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
    });
  }

  async check(): Promise<{ database: CheckResult; redis: CheckResult }> {
    const [database, redis] = await Promise.all([
      this.time(async () => {
        await this.prisma.$queryRaw`select 1`;
      }),
      this.time(async () => {
        if (this.redis.status === 'wait') await this.redis.connect();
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

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.redis.quit()]);
  }
}
