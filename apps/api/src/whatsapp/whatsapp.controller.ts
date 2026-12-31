import { Body, Controller, Get, HttpCode, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { whatsappUpdateSchema, type WhatsappUpdate } from '@nextzen/shared';
import { CurrentUser, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { WhatsappService } from './whatsapp.service';

@ApiTags('admin')
@ApiBearerAuth()
@RequirePermissions('settings.manage')
@Controller('admin/whatsapp')
export class WhatsappController {
  constructor(private readonly whatsapp: WhatsappService) {}

  @Get()
  @ApiOperation({ summary: 'WhatsApp connection and the approval of each text' })
  status(@Query('fresh') fresh?: string) {
    return this.whatsapp.status(fresh === '1');
  }

  @Put()
  @ApiOperation({ summary: 'Connect WhatsApp; the token is stored encrypted and never returned' })
  update(
    @CurrentUser() u: RequestUser,
    @Body(new ZodPipe(whatsappUpdateSchema)) b: WhatsappUpdate,
  ) {
    return this.whatsapp.update(u.id, b);
  }

  @Post('templates')
  @HttpCode(200)
  @ApiOperation({ summary: 'Send the missing texts to Meta for approval' })
  templates() {
    return this.whatsapp.makeTemplates();
  }

  @Post('test')
  @HttpCode(200)
  @ApiOperation({ summary: 'Send a test code to your own number' })
  test(@CurrentUser() u: RequestUser) {
    return this.whatsapp.test(u.id);
  }
}
