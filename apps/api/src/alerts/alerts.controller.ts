import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { pushDeviceSchema, pushRemoveSchema, type PushDevice } from '@nextzen/shared';
import { z } from 'zod';
import { CurrentUser, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { AlertsService } from './alerts.service';

const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

@ApiTags('alerts')
@ApiBearerAuth()
@Controller('alerts')
export class AlertsController {
  constructor(private readonly alerts: AlertsService) {}

  @Get()
  list(
    @CurrentUser() u: RequestUser,
    @Query(new ZodPipe(pageQuery)) q: z.output<typeof pageQuery>,
  ) {
    return this.alerts.list(u.id, q);
  }

  @Get('unread')
  unread(@CurrentUser() u: RequestUser) {
    return this.alerts.unread(u.id);
  }

  @Post('read')
  @HttpCode(200)
  @ApiOperation({ summary: 'Everything has been seen' })
  read(@CurrentUser() u: RequestUser) {
    return this.alerts.markRead(u.id);
  }

  @Get('push/key')
  @ApiOperation({ summary: 'Public key a browser needs to subscribe' })
  key() {
    return this.alerts.publicKey();
  }

  @Post('push')
  @HttpCode(200)
  @ApiOperation({ summary: 'Send alerts to this browser' })
  add(@CurrentUser() u: RequestUser, @Body(new ZodPipe(pushDeviceSchema)) d: PushDevice) {
    return this.alerts.addDevice(u.id, u.sessionId, d);
  }

  @Post('push/remove')
  @HttpCode(200)
  remove(
    @CurrentUser() u: RequestUser,
    @Body(new ZodPipe(pushRemoveSchema)) b: { endpoint: string },
  ) {
    return this.alerts.removeDevice(u.id, b.endpoint);
  }
}
