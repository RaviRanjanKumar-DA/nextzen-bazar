import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { TokenService } from './token.service';

export interface RequestUser {
  id: string;
  roles: string[];
}

type AuthedRequest = Request & { user?: RequestUser };

/** Requires "Authorization: Bearer <access token>". Puts { id, roles } on the request. */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly tokens: TokenService) {}

  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException('Please log in');
    const p = this.tokens.verifyAccess(token);
    req.user = { id: p.sub, roles: p.roles };
    return true;
  }
}

/** @CurrentUser() user: RequestUser — only on routes behind JwtAuthGuard. */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): RequestUser => {
    const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user) throw new UnauthorizedException('Please log in');
    return user;
  },
);
