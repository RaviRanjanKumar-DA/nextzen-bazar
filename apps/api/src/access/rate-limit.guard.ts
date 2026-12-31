import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import type Redis from 'ioredis';
import { REDIS } from '../redis/redis.module';
import { isWebServer } from './client-ip';
import { RATE_LIMIT, type AuthedRequest, type RateLimitOptions } from './decorators';

/** Default: 120 requests/minute per IP, per route. Routes can tighten or disable it with @RateLimit(). */
export const DEFAULT_RATE_LIMIT: RateLimitOptions = { limit: 120, windowSec: 60 };

/**
 * Fixed-window limiter in Redis (shared across API instances).
 * Sets X-RateLimit-Limit / X-RateLimit-Remaining, and Retry-After on 429.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== 'http') return true;
    const opts = this.reflector.getAllAndOverride<RateLimitOptions | false | undefined>(
      RATE_LIMIT,
      [ctx.getHandler(), ctx.getClass()],
    );
    if (opts === false) return true;
    const { limit, windowSec } = opts ?? DEFAULT_RATE_LIMIT;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (isWebServer(req)) return true; // pages it builds for everybody
    const res = ctx.switchToHttp().getResponse<Response>();
    const route = `${ctx.getClass().name}.${ctx.getHandler().name}`;
    const who = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const window = Math.floor(Date.now() / 1000 / windowSec);
    const key = `rl:${route}:${who}:${window}`;

    const count = await this.redis.incr(key);
    if (count === 1) await this.redis.expire(key, windowSec + 1);

    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, limit - count)));
    if (count > limit) {
      const retryAfter = windowSec - (Math.floor(Date.now() / 1000) % windowSec);
      res.setHeader('Retry-After', String(retryAfter));
      throw new HttpException(
        { message: 'Too many requests. Please slow down.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return true;
  }
}
