import {
  CanActivate,
  ExecutionContext,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { isStaff } from '@nextzen/shared';
import type { AuthedRequest } from './decorators';
import { MaintenanceService } from './maintenance.service';

/** Always reachable, so people can log in, read policies and staff can switch it off. */
const OPEN = ['/v1/auth', '/v1/site', '/v1/health', '/v1/pages', '/v1/admin', '/docs'];

/**
 * Runs after AccessGuard. During maintenance, non-staff requests get 503 with the
 * bilingual message in details, which the apps show as a full-screen notice.
 */
@Injectable()
export class MaintenanceGuard implements CanActivate {
  constructor(private readonly maintenance: MaintenanceService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const path = req.path ?? req.url;
    if (OPEN.some((p) => path === p || path.startsWith(`${p}/`))) return true;
    const m = await this.maintenance.get();
    if (!m.enabled || (req.user && isStaff(req.user.roles))) return true;
    throw new ServiceUnavailableException({
      message: m.message.en,
      details: { maintenance: true, message: m.message },
    });
  }
}
