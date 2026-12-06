import { Inject, Injectable } from '@nestjs/common';
import { SUPER_ADMIN } from '@nextzen/shared';
import type Redis from 'ioredis';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';

export interface UserAccess {
  status: 'active' | 'blocked' | 'deleted';
  roles: string[];
  permissions: string[];
}

const TTL_SEC = 60;
const key = (userId: string) => `access:user:${userId}`;

/**
 * Looks up a user's current status, roles and permissions (cached in Redis for 60 s).
 * Because guards use this instead of the roles inside the JWT, a role change or a block
 * takes effect on the very next request once `invalidate()` is called.
 */
@Injectable()
export class AccessService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async get(userId: string): Promise<UserAccess | null> {
    const cached = await this.redis.get(key(userId));
    if (cached) return JSON.parse(cached) as UserAccess;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        status: true,
        roles: {
          select: {
            role: {
              select: {
                key: true,
                permissions: { select: { permission: { select: { key: true } } } },
              },
            },
          },
        },
      },
    });
    if (!user) return null;

    const roles = user.roles.map((r) => r.role.key).sort();
    // Super Admin always holds every permission, including ones added later.
    const permissions = roles.includes(SUPER_ADMIN)
      ? (await this.prisma.permission.findMany({ select: { key: true } })).map((p) => p.key).sort()
      : [
          ...new Set(user.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key))),
        ].sort();
    const access: UserAccess = { status: user.status, roles, permissions };
    await this.redis.set(key(userId), JSON.stringify(access), 'EX', TTL_SEC);
    return access;
  }

  async invalidate(userId: string): Promise<void> {
    await this.redis.del(key(userId));
  }
}
