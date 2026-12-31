import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ModulesService } from './modules.service';
import { PagesService } from './pages.service';
import { SiteController } from './site.controller';
import { SiteService } from './site.service';

/** Public site info + admin settings: contact, pages, maintenance, modules by city. */
@Module({
  imports: [AuthModule],
  controllers: [SiteController],
  providers: [SiteService, PagesService, ModulesService],
  exports: [SiteService, ModulesService],
})
export class SettingsModule {}
