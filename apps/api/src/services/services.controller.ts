import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  bookingListSchema,
  bookingSchema,
  orderCancelSchema,
  rescheduleSchema,
  reviewSchema,
  slotQuerySchema,
  type BookingData,
  type BookingListQuery,
  type SlotQuery,
} from '@nextzen/shared';
import { z } from 'zod';
import {
  CurrentUser,
  Public,
  RateLimit,
  RequirePermissions,
  type RequestUser,
} from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { BookingsService } from './bookings.service';
import { ServiceCatalogService } from './service-catalog.service';

const cityQuery = z.object({ city: z.string().max(60) });
type CityQuery = z.output<typeof cityQuery>;

@ApiTags('services')
@Public()
@RateLimit({ limit: 3000, windowSec: 60 }) // the web server asks for many customers from one IP
@Controller('services')
export class ServicesController {
  constructor(
    private readonly catalog: ServiceCatalogService,
    private readonly bookings: BookingsService,
  ) {}

  @Get('categories')
  @ApiOperation({ summary: 'Kinds of home service in a city, with the lowest price' })
  categories(@Query(new ZodPipe(cityQuery)) q: CityQuery) {
    return this.catalog.categories(q.city);
  }

  @Get('categories/:slug')
  @ApiOperation({ summary: 'One kind of service: price list, rating and reviews' })
  category(@Param('slug') slug: string, @Query(new ZodPipe(cityQuery)) q: CityQuery) {
    return this.catalog.category(slug, q.city);
  }

  @Get('slots')
  @RateLimit({ limit: 120, windowSec: 60 })
  @ApiOperation({ summary: 'Arrival times for the next 7 days, and which are free' })
  slots(@Query(new ZodPipe(slotQuerySchema)) q: SlotQuery) {
    return this.bookings.slots(q);
  }
}

@ApiTags('bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  @RequirePermissions('orders.create')
  @RateLimit({ limit: 30, windowSec: 60 }) // many phones share one mobile-network IP
  @ApiOperation({ summary: 'Book a home service' })
  create(@CurrentUser() u: RequestUser, @Body(new ZodPipe(bookingSchema)) b: BookingData) {
    return this.bookings.create(u.id, b);
  }

  @Get()
  @RequirePermissions('orders.read.own')
  list(@CurrentUser() u: RequestUser, @Query(new ZodPipe(bookingListSchema)) q: BookingListQuery) {
    return this.bookings.list({ customerId: u.id }, q, 'customer');
  }

  @Get(':id')
  @RequirePermissions('orders.read.own')
  get(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.get({ id, customerId: u.id }, 'customer');
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermissions('orders.read.own')
  cancel(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(orderCancelSchema)) b: { reason: string },
  ) {
    return this.bookings.cancel(u.id, id, b.reason);
  }

  @Post(':id/reschedule')
  @HttpCode(200)
  @RequirePermissions('orders.read.own')
  reschedule(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(rescheduleSchema)) b: { slotStart: string },
  ) {
    return this.bookings.reschedule(u.id, id, b.slotStart);
  }

  @Post(':id/review')
  @RequirePermissions('reviews.write')
  review(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(reviewSchema)) b: { rating: number; comment?: string },
  ) {
    return this.bookings.review(u.id, id, b);
  }
}
