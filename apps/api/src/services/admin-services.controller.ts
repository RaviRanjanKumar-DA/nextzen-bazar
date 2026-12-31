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
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  adminBookingUpdateSchema,
  bookingListSchema,
  categoryInputSchema,
  photoDecisionSchema,
  type PhotoDecision,
  providerDecisionSchema,
  serviceInputSchema,
  serviceSettingsSchema,
  skillsSchema,
  type AdminBookingUpdate,
  type BookingListQuery,
  type CategoryInput,
  type ProviderDecision,
  type ServiceData,
  type ServiceSettings,
} from '@nextzen/shared';
import { z } from 'zod';
import { CurrentUser, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { vendorListQuery } from '../shop/admin-shop.controller';
import { BookingsService } from './bookings.service';
import { ProvidersService } from './providers.service';
import { ServiceCatalogService } from './service-catalog.service';

/** `photo=1`: only those with a photo that waits for our check. */
const workerListQuery = vendorListQuery.extend({ photo: z.literal('1').optional() });

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/services')
export class AdminServicesController {
  constructor(
    private readonly catalog: ServiceCatalogService,
    private readonly providers: ProvidersService,
    private readonly bookings: BookingsService,
  ) {}

  @Get('providers')
  @RequirePermissions('kyc.approve')
  providerList(@Query(new ZodPipe(workerListQuery)) q: z.output<typeof workerListQuery>) {
    return this.providers.adminList(q);
  }

  @Post('providers/:id/status')
  @HttpCode(200)
  @RequirePermissions('kyc.approve')
  @ApiOperation({ summary: 'Approve (after the ID check), reject or suspend a worker' })
  decide(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(providerDecisionSchema)) b: ProviderDecision,
  ) {
    return this.providers.decide(u.id, id, b);
  }

  @Post('providers/:id/photo')
  @HttpCode(200)
  @RequirePermissions('kyc.approve')
  @ApiOperation({ summary: 'The photo shows the same person as the ID, or ask for another one' })
  photo(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(photoDecisionSchema)) b: PhotoDecision,
  ) {
    return this.providers.decidePhoto(id, b);
  }

  @Put('providers/:id/skills')
  @RequirePermissions('kyc.approve')
  skills(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(skillsSchema)) b: { categoryIds: string[] },
  ) {
    return this.providers.adminSkills(id, b.categoryIds);
  }

  @Get('bookings')
  @RequirePermissions('orders.read.all')
  bookingList(@Query(new ZodPipe(bookingListSchema)) q: BookingListQuery) {
    return this.bookings.list({}, q, 'staff');
  }

  @Get('bookings/:id/workers')
  @RequirePermissions('orders.manage.all')
  @ApiOperation({ summary: 'Workers who are free to do this booking' })
  workers(@Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.workersFor(id);
  }

  @Post('bookings/:id/status')
  @HttpCode(200)
  @RequirePermissions('orders.manage.all')
  @ApiOperation({ summary: 'Assign a worker, cancel, or mark finished without the code' })
  updateBooking(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(adminBookingUpdateSchema)) b: AdminBookingUpdate,
  ) {
    return this.bookings.adminUpdate(u.id, id, b);
  }

  @Get('catalog')
  @RequirePermissions('catalog.manage.all')
  list() {
    return this.catalog.adminList();
  }

  @Post('categories')
  @RequirePermissions('catalog.manage.all')
  addCategory(@Body(new ZodPipe(categoryInputSchema)) b: Required<CategoryInput>) {
    return this.catalog.saveCategory(b);
  }

  @Put('categories/:id')
  @RequirePermissions('catalog.manage.all')
  editCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(categoryInputSchema)) b: Required<CategoryInput>,
  ) {
    return this.catalog.saveCategory(b, id);
  }

  @Post('items')
  @RequirePermissions('catalog.manage.all')
  addService(@Body(new ZodPipe(serviceInputSchema)) b: ServiceData) {
    return this.catalog.saveService(b);
  }

  @Put('items/:id')
  @RequirePermissions('catalog.manage.all')
  editService(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(serviceInputSchema)) b: ServiceData,
  ) {
    return this.catalog.saveService(b, id);
  }

  @Get('settings')
  @RequirePermissions('settings.manage')
  getSettings() {
    return this.catalog.settings();
  }

  @Put('settings')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Commission, working hours and notice time' })
  saveSettings(
    @CurrentUser() u: RequestUser,
    @Body(new ZodPipe(serviceSettingsSchema)) b: ServiceSettings,
  ) {
    return this.catalog.saveSettings(u.id, b);
  }
}
