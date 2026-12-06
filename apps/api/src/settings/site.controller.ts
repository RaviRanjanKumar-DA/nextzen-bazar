import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  cityActiveSchema,
  contactSettingsSchema,
  legalSettingsSchema,
  maintenanceSchema,
  moduleFlagSchema,
  pageContentSchema,
  pageSlugSchema,
  type ContactSettings,
  type LegalSettings,
  type MaintenanceSettings,
  type ModuleFlagUpdate,
  type PageContent,
  type PageSlug,
} from '@nextzen/shared';
import { MaintenanceService } from '../access/maintenance.service';
import { CurrentUser, Public, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { ModulesService } from './modules.service';
import { PagesService } from './pages.service';
import { SiteService } from './site.service';

@ApiTags('site')
@Controller()
export class SiteController {
  constructor(
    private readonly site: SiteService,
    private readonly pages: PagesService,
    private readonly modules: ModulesService,
    private readonly maintenance: MaintenanceService,
  ) {}

  @Public()
  @Get('site')
  @ApiOperation({ summary: 'Public site info: name, logo, contact details and social links' })
  info() {
    return this.site.info();
  }

  @ApiBearerAuth()
  @Get('admin/settings/contact')
  @RequirePermissions('settings.manage')
  contact() {
    return this.site.contact();
  }

  @ApiBearerAuth()
  @Put('admin/settings/contact')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Update phone, WhatsApp, email, address and social links' })
  update(
    @CurrentUser() user: RequestUser,
    @Body(new ZodPipe(contactSettingsSchema)) body: ContactSettings,
  ) {
    return this.site.updateContact(user.id, body);
  }

  // ─── Legal & grievance ───

  @ApiBearerAuth()
  @Get('admin/settings/legal')
  @RequirePermissions('settings.manage')
  legal() {
    return this.site.legal();
  }

  @ApiBearerAuth()
  @Put('admin/settings/legal')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Business details (legal name, GSTIN…) and grievance officer' })
  updateLegal(
    @CurrentUser() user: RequestUser,
    @Body(new ZodPipe(legalSettingsSchema)) body: LegalSettings,
  ) {
    return this.site.updateLegal(user.id, body);
  }

  // ─── Policy & About pages ───

  @Public()
  @Get('pages/:slug')
  @ApiOperation({ summary: 'A policy/about page in Hindi and English' })
  page(@Param('slug', new ZodPipe(pageSlugSchema)) slug: PageSlug) {
    return this.pages.get(slug);
  }

  @ApiBearerAuth()
  @Get('admin/pages')
  @RequirePermissions('settings.manage')
  pageList() {
    return this.pages.list();
  }

  @ApiBearerAuth()
  @Put('admin/pages/:slug')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Save a page (Hindi + English)' })
  savePage(
    @CurrentUser() user: RequestUser,
    @Param('slug', new ZodPipe(pageSlugSchema)) slug: PageSlug,
    @Body(new ZodPipe(pageContentSchema)) body: PageContent,
  ) {
    return this.pages.update(user.id, slug, body);
  }

  // ─── Maintenance ───

  @ApiBearerAuth()
  @Get('admin/settings/maintenance')
  @RequirePermissions('settings.manage')
  getMaintenance() {
    return this.maintenance.get();
  }

  @ApiBearerAuth()
  @Put('admin/settings/maintenance')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Turn maintenance mode on/off with a Hindi + English message' })
  setMaintenance(
    @CurrentUser() user: RequestUser,
    @Body(new ZodPipe(maintenanceSchema)) body: MaintenanceSettings,
  ) {
    return this.maintenance.update(user.id, body);
  }

  // ─── Modules by city ───

  @ApiBearerAuth()
  @Get('admin/modules')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Cities, modules and their on/off switches' })
  moduleFlags() {
    return this.modules.admin();
  }

  @ApiBearerAuth()
  @Put('admin/modules')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Switch a module on/off for one city (or the all-cities default)' })
  setModule(@Body(new ZodPipe(moduleFlagSchema)) body: ModuleFlagUpdate) {
    return this.modules.setFlag(body);
  }

  @ApiBearerAuth()
  @Patch('admin/cities/:id')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Make a city live or hide it' })
  setCity(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(cityActiveSchema)) body: { isActive: boolean },
  ) {
    return this.modules.setCityActive(id, body.isActive);
  }
}
