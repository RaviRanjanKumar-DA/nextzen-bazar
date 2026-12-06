import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';

export const IS_PUBLIC = 'access:public';
export const REQUIRED_PERMISSIONS = 'access:permissions';
export const REQUIRED_ROLES = 'access:roles';
export const RATE_LIMIT = 'access:rate_limit';

/** Every route needs a logged-in user unless marked @Public(). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** User must have ALL of these permissions (from any of their roles). */
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS, permissions);

/** User must have AT LEAST ONE of these roles. Prefer permissions; use roles for coarse areas. */
export const Roles = (...roles: string[]) => SetMetadata(REQUIRED_ROLES, roles);

export interface RateLimitOptions {
  limit: number;
  windowSec: number;
}
/** Override the default per-IP/per-user limit for a route. `false` disables limiting (health checks). */
export const RateLimit = (opts: RateLimitOptions | false) => SetMetadata(RATE_LIMIT, opts);

export interface RequestUser {
  id: string;
  roles: string[];
  permissions: string[];
  sessionId?: string; // the logged-in device (refresh-token family)
}

export type AuthedRequest = Request & { user?: RequestUser };

/** @CurrentUser() user: RequestUser — on any non-public route. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): RequestUser => {
    const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user) throw new UnauthorizedException('Please log in');
    return user;
  },
);
