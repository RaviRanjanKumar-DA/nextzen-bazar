import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  aiProviderIdSchema,
  aiProviderUpdateSchema,
  roleCreateSchema,
  roleKeySchema,
  roleUpdateSchema,
  type AiProviderId,
  type AiProviderUpdate,
  type RoleCreate,
  type RoleUpdate,
} from '@nextzen/shared';
import { CurrentUser, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AdminAiService } from './admin-ai.service';
import { AdminRolesService } from './admin-roles.service';

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminRolesController {
  constructor(
    private readonly roles: AdminRolesService,
    private readonly ai: AdminAiService,
  ) {}

  @Get('permissions')
  @RequirePermissions('users.read.all')
  @ApiOperation({ summary: 'All permissions with descriptions' })
  permissions() {
    return this.roles.permissions();
  }

  @Get('roles')
  @RequirePermissions('users.read.all')
  @ApiOperation({ summary: 'Roles with their permissions and number of users' })
  list() {
    return this.roles.list();
  }

  @Post('roles')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Create a custom role (only with permissions you hold)' })
  create(@CurrentUser() u: RequestUser, @Body(new ZodPipe(roleCreateSchema)) body: RoleCreate) {
    return this.roles.create(u.id, body);
  }

  @Patch('roles/:key')
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Rename a role or change its permissions (applies immediately)' })
  update(
    @CurrentUser() u: RequestUser,
    @Param('key', new ZodPipe(roleKeySchema)) key: string,
    @Body(new ZodPipe(roleUpdateSchema)) body: RoleUpdate,
  ) {
    return this.roles.update(u.id, key, body);
  }

  @Delete('roles/:key')
  @HttpCode(204)
  @RequirePermissions('roles.manage')
  @ApiOperation({ summary: 'Delete a custom role that no user has' })
  remove(@Param('key', new ZodPipe(roleKeySchema)) key: string) {
    return this.roles.remove(key);
  }

  @Get('ai/providers')
  @RequirePermissions('ai.manage')
  @ApiOperation({ summary: 'AI providers: key saved (last 4 only), on/off, model' })
  aiList() {
    return this.ai.list();
  }

  @Put('ai/providers/:id')
  @RequirePermissions('ai.manage')
  @ApiOperation({ summary: 'Save an AI key (encrypted) and/or settings for a provider' })
  aiUpdate(
    @CurrentUser() u: RequestUser,
    @Param('id', new ZodPipe(aiProviderIdSchema)) id: AiProviderId,
    @Body(new ZodPipe(aiProviderUpdateSchema)) body: AiProviderUpdate,
  ) {
    return this.ai.update(u.id, id, body);
  }

  @Delete('ai/providers/:id/key')
  @RequirePermissions('ai.manage')
  @ApiOperation({ summary: 'Delete the saved key for a provider (turns it off)' })
  aiRemoveKey(
    @CurrentUser() u: RequestUser,
    @Param('id', new ZodPipe(aiProviderIdSchema)) id: AiProviderId,
  ) {
    return this.ai.removeKey(u.id, id);
  }
}
