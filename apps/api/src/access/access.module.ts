import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuditService } from '../audit/audit.service';
import { TokenService } from '../auth/token.service';
import { AccessGuard } from './access.guard';
import { AccessService } from './access.service';
import { MaintenanceGuard } from './maintenance.guard';
import { MaintenanceService } from './maintenance.service';
import { RateLimitGuard } from './rate-limit.guard';

/** Global security layer. Guard order: rate limit → authentication + permissions → maintenance. */
@Global()
@Module({
  providers: [
    TokenService,
    AccessService,
    AuditService,
    MaintenanceService,
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: AccessGuard },
    { provide: APP_GUARD, useClass: MaintenanceGuard },
  ],
  exports: [TokenService, AccessService, AuditService, MaintenanceService],
})
export class AccessModule {}
