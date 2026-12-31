import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { PgStore } from './pg-store';

export const REDIS = Symbol('REDIS');

/** One shared Redis connection (cache, OTPs, rate limits), or the same commands on Postgres. */
@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [ENV, PrismaService],
      useFactory: (env: Env, prisma: PrismaService) =>
        env.REDIS_URL === 'postgres'
          ? new PgStore(prisma) // has every command we use, not all of Redis
          : new Redis(env.REDIS_URL, {
              maxRetriesPerRequest: 2,
              connectTimeout: 2000,
              lazyConnect: false,
            }),
    },
  ],
  exports: [REDIS],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onModuleDestroy(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}
