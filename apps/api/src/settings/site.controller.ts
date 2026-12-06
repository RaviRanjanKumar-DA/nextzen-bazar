import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { contactSettingsSchema, type ContactSettings } from '@nextzen/shared';
import { CurrentUser, Public, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { SiteService } from './site.service';

@ApiTags('site')
@Controller()
export class SiteController {
  constructor(private readonly site: SiteService) {}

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
}
