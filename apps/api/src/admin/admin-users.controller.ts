import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { staffInviteSchema, type StaffInvite } from '@nextzen/shared';
import { z } from 'zod';
import { CurrentUser, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminUsersService } from './admin-users.service';

const page = {
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
};
const userListQuery = z.object({
  q: z.string().max(100).optional(),
  role: z.string().max(40).optional(),
  status: z.enum(['active', 'blocked', 'deleted']).optional(),
  ...page,
});
const auditQuery = z.object({
  entityType: z.string().max(40).optional(),
  entityId: z.string().max(64).optional(),
  actorId: z.string().uuid().optional(),
  action: z.string().max(80).optional(),
  ...page,
});
const roleBody = z.object({ role: z.string().min(2).max(40) });
const blockBody = z.object({ reason: z.string().trim().min(3).max(255) });

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminUsersController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly dashboard: AdminDashboardService,
  ) {}

  @Get('dashboard')
  @RequirePermissions('users.read.all')
  @ApiOperation({ summary: "Today's numbers (IST), staff without 2-step, maintenance state" })
  stats() {
    return this.dashboard.stats();
  }

  @Get('users')
  @RequirePermissions('users.read.all')
  @ApiOperation({ summary: 'Search users (phone, email, name), filter by role/status' })
  list(@Query(new ZodPipe(userListQuery)) q: z.infer<typeof userListQuery>) {
    return this.users.list(q);
  }

  @Post('users')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Add a staff member by phone (before their first login)' })
  @ApiBody({ schema: { example: { phone: '9876543210', name: 'Amit', roles: ['executive'] } } })
  invite(@CurrentUser() me: RequestUser, @Body(new ZodPipe(staffInviteSchema)) b: StaffInvite) {
    return this.users.invite(me.id, b);
  }

  @Post('users/:id/2fa/reset')
  @HttpCode(200)
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Turn off 2-step for a staff member who lost their phone' })
  resetTwoFactor(@CurrentUser() me: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.resetTwoFactor(me.id, id);
  }

  @Get('users/:id')
  @RequirePermissions('users.read.all')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.get(id);
  }

  @Post('users/:id/roles')
  @HttpCode(200)
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Give a user a role (takes effect immediately)' })
  @ApiBody({ schema: { example: { role: 'vendor' } } })
  grant(
    @CurrentUser() me: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(roleBody)) b: { role: string },
  ) {
    return this.users.grantRole(me.id, id, b.role);
  }

  @Delete('users/:id/roles/:role')
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Remove a role from a user' })
  revoke(
    @CurrentUser() me: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('role') role: string,
  ) {
    return this.users.revokeRole(me.id, id, role);
  }

  @Post('users/:id/block')
  @HttpCode(200)
  @RequirePermissions('users.manage')
  @ApiOperation({ summary: 'Block a user and end all their sessions' })
  @ApiBody({ schema: { example: { reason: 'Fraudulent orders' } } })
  block(
    @CurrentUser() me: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(blockBody)) b: { reason: string },
  ) {
    return this.users.block(me.id, id, b.reason);
  }

  @Post('users/:id/unblock')
  @HttpCode(200)
  @RequirePermissions('users.manage')
  unblock(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.unblock(id);
  }

  @Get('audit-logs')
  @RequirePermissions('audit.read')
  @ApiOperation({
    summary: 'Audit trail: who did what, when (filter by entity, actor, action prefix)',
  })
  auditLogs(@Query(new ZodPipe(auditQuery)) q: z.infer<typeof auditQuery>) {
    return this.users.auditLogs(q);
  }
}
