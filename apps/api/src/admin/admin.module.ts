import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminAiService } from './admin-ai.service';
import { AdminDashboardService } from './admin-dashboard.service';
import { AdminRolesController } from './admin-roles.controller';
import { AdminRolesService } from './admin-roles.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';

/** Admin APIs: users, roles & permissions, AI provider keys, audit log. */
@Module({
  imports: [AuthModule],
  controllers: [AdminUsersController, AdminRolesController],
  providers: [AdminUsersService, AdminRolesService, AdminAiService, AdminDashboardService],
  exports: [AdminAiService],
})
export class AdminModule {}
