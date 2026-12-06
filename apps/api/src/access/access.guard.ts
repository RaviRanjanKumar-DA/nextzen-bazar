import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TokenService } from '../auth/token.service';
import { AccessService } from './access.service';
import { IS_PUBLIC, REQUIRED_PERMISSIONS, REQUIRED_ROLES, type AuthedRequest } from './decorators';
import { currentContext } from './request-context';

/**
 * Global guard (secure by default):
 *  1. @Public() routes pass.
 *  2. Otherwise a valid Bearer access token is required.
 *  3. Current status/roles/permissions come from AccessService (not the token), so blocks and
 *     role changes apply immediately.
 *  4. @RequirePermissions / @Roles are enforced.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenService,
    private readonly access: AccessService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Please log in');
    const payload = this.tokens.verifyAccess(token);
    if (payload.sid && (await this.tokens.isRevoked(payload.sid)))
      throw new UnauthorizedException('Session expired. Please log in again.');

    const access = await this.access.get(payload.sub);
    if (!access) throw new UnauthorizedException('Session expired. Please log in again.');
    if (access.status !== 'active')
      throw new ForbiddenException('This account is blocked. Please contact support.');

    req.user = {
      id: payload.sub,
      roles: access.roles,
      permissions: access.permissions,
      sessionId: payload.sid,
    };
    const store = currentContext();
    if (store) store.userId = payload.sub;

    const roles = this.reflector.getAllAndOverride<string[]>(REQUIRED_ROLES, targets);
    if (roles?.length && !roles.some((r) => access.roles.includes(r))) {
      throw new ForbiddenException('You do not have permission to do this');
    }
    const perms = this.reflector.getAllAndMerge<string[]>(REQUIRED_PERMISSIONS, targets);
    if (perms?.length && !perms.every((p) => access.permissions.includes(p))) {
      throw new ForbiddenException('You do not have permission to do this');
    }
    return true;
  }
}
