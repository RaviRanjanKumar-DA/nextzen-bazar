import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  accountPageSchema,
  bookingListSchema,
  extraChargeSchema,
  partnerUpiSchema,
  providerJobUpdateSchema,
  providerProfileSchema,
  type BookingListQuery,
  type ExtraCharge,
  type ProviderJobUpdate,
  type ProviderProfile,
} from '@nextzen/shared';
import { z } from 'zod';
import { CurrentUser, RateLimit, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { LedgerService } from '../accounts/ledger.service';
import { BookingsService } from './bookings.service';
import { ProvidersService } from './providers.service';

const onlineBody = z.object({ isOnline: z.boolean() }).strict();

/** The worker's side. Every query is limited to the caller's own jobs. */
@ApiTags('provider')
@ApiBearerAuth()
@Controller('provider')
export class ProviderController {
  constructor(
    private readonly providers: ProvidersService,
    private readonly bookings: BookingsService,
    private readonly ledger: LedgerService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My worker profile or application (provider: null if none)' })
  mine(@CurrentUser() u: RequestUser) {
    return this.providers.mine(u.id);
  }

  @Put()
  @RequirePermissions('profile.manage.own')
  @ApiOperation({ summary: 'Apply to work, or update my details' })
  apply(
    @CurrentUser() u: RequestUser,
    @Body(new ZodPipe(providerProfileSchema)) b: ProviderProfile,
  ) {
    return this.providers.apply(u.id, b);
  }

  @Post('photo')
  @HttpCode(200)
  @RequirePermissions('profile.manage.own')
  @RateLimit({ limit: 10, windowSec: 60 })
  @ApiConsumes('image/jpeg', 'image/png', 'image/webp')
  @ApiOperation({ summary: 'My face photo (raw bytes). Customers see it after our check.' })
  photo(@CurrentUser() u: RequestUser, @Body() data: unknown) {
    return this.providers.setPhoto(u.id, data);
  }

  @Put('online')
  @RequirePermissions('schedule.manage.own')
  @ApiOperation({ summary: 'Start or stop taking new jobs' })
  setOnline(
    @CurrentUser() u: RequestUser,
    @Body(new ZodPipe(onlineBody)) b: { isOnline: boolean },
  ) {
    return this.providers.setOnline(u.id, b.isOnline);
  }

  @Get('stats')
  @RequirePermissions('bookings.read.assigned')
  async stats(@CurrentUser() u: RequestUser) {
    return this.providers.stats(await this.providers.require(u.id));
  }

  @Get('jobs/new')
  @RequirePermissions('bookings.read.assigned')
  @ApiOperation({ summary: 'Jobs nobody has taken yet that I could do' })
  async newJobs(@CurrentUser() u: RequestUser) {
    return this.bookings.openJobs(await this.providers.require(u.id));
  }

  @Get('jobs')
  @RequirePermissions('bookings.read.assigned')
  async jobs(
    @CurrentUser() u: RequestUser,
    @Query(new ZodPipe(bookingListSchema)) q: BookingListQuery,
  ) {
    const { id: providerId } = await this.providers.require(u.id);
    return this.bookings.list({ providerId }, q, 'provider');
  }

  @Post('jobs/:id/accept')
  @HttpCode(200)
  @RequirePermissions('bookings.update.assigned')
  async accept(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.accept(await this.providers.require(u.id), id);
  }

  @Post('jobs/:id/status')
  @HttpCode(200)
  @RequirePermissions('bookings.update.assigned')
  @ApiOperation({ summary: 'Set off, start, finish (with the customer’s code) or give it back' })
  async move(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(providerJobUpdateSchema)) b: ProviderJobUpdate,
  ) {
    return this.bookings.providerUpdate(await this.providers.require(u.id), id, b);
  }

  @Put('jobs/:id/extra')
  @RequirePermissions('bookings.update.assigned')
  @ApiOperation({ summary: 'Extra charge for parts or more work; the customer gets a new code' })
  async extra(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(extraChargeSchema)) b: ExtraCharge,
  ) {
    return this.bookings.setExtra(await this.providers.require(u.id), id, b);
  }

  @Get('account')
  @RequirePermissions('payouts.read.own')
  @ApiOperation({ summary: 'What I owe, what I am owed, and every line of it' })
  async account(
    @CurrentUser() u: RequestUser,
    @Query(new ZodPipe(accountPageSchema)) q: { page: number },
  ) {
    return this.ledger.account('provider', (await this.providers.require(u.id)).id, q.page);
  }

  @Put('account/upi')
  @RequirePermissions('payouts.read.own')
  @ApiOperation({ summary: 'UPI ID my money is sent to' })
  async setUpi(
    @CurrentUser() u: RequestUser,
    @Body(new ZodPipe(partnerUpiSchema)) b: { upiId: string },
  ) {
    return this.ledger.setUpi('provider', (await this.providers.require(u.id)).id, b.upiId);
  }
}
