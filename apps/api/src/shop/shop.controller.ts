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
  cartSchema,
  checkoutSchema,
  orderCancelSchema,
  orderListSchema,
  productQuerySchema,
  reviewSchema,
  type CartLine,
  type CheckoutData,
  type OrderListQuery,
  type ProductQuery,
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
import { CartService } from './cart.service';
import { CatalogService } from './catalog.service';
import { OrdersService } from './orders.service';

const quoteQuery = z.object({ city: z.string().max(60) });

/** Pages are rendered by the web server, so many customers share its one IP address. */
const BROWSE = { limit: 3000, windowSec: 60 };

@ApiTags('shop')
@Public()
@RateLimit(BROWSE)
@Controller('shop')
export class ShopController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly cart: CartService,
  ) {}

  @Get('categories')
  @ApiOperation({ summary: 'Categories on sale' })
  categories() {
    return this.catalog.categories();
  }

  @Get('products')
  @ApiOperation({ summary: 'Search and filter products sold in a city' })
  products(@Query(new ZodPipe(productQuerySchema)) q: ProductQuery) {
    return this.catalog.products(q);
  }

  @Get('products/:slug')
  product(@Param('slug') slug: string) {
    return this.catalog.product(slug);
  }

  @Get('stores/:slug')
  @ApiOperation({ summary: 'A shop: name, address and licence numbers' })
  store(@Param('slug') slug: string) {
    return this.catalog.shop(slug);
  }

  @Get('sitemap')
  sitemap() {
    return this.catalog.sitemap();
  }

  @Post('quote')
  @HttpCode(200)
  @RateLimit({ limit: 120, windowSec: 60 })
  @ApiOperation({
    summary: 'Price a cart for a city: totals, delivery, problems. No login needed.',
  })
  quote(
    @Query(new ZodPipe(quoteQuery)) q: { city: string },
    @Body(new ZodPipe(cartSchema)) b: { items: CartLine[] },
  ) {
    return this.cart.quote(b.items, q.city);
  }
}

@ApiTags('orders')
@ApiBearerAuth()
@Controller()
export class OrdersController {
  constructor(
    private readonly cart: CartService,
    private readonly orders: OrdersService,
  ) {}

  @Get('cart')
  @RequirePermissions('orders.create')
  getCart(@CurrentUser() u: RequestUser) {
    return this.cart.get(u.id);
  }

  @Put('cart')
  @RequirePermissions('orders.create')
  @ApiOperation({ summary: 'Replace my saved cart' })
  putCart(@CurrentUser() u: RequestUser, @Body(new ZodPipe(cartSchema)) b: { items: CartLine[] }) {
    return this.cart.replace(u.id, b.items);
  }

  @Post('cart/merge')
  @HttpCode(200)
  @RequirePermissions('orders.create')
  @ApiOperation({ summary: 'Add a guest cart to my saved cart (on login)' })
  mergeCart(
    @CurrentUser() u: RequestUser,
    @Body(new ZodPipe(cartSchema)) b: { items: CartLine[] },
  ) {
    return this.cart.merge(u.id, b.items);
  }

  @Post('orders')
  @RequirePermissions('orders.create')
  @RateLimit({ limit: 30, windowSec: 60 }) // many phones share one mobile-network IP
  @ApiOperation({ summary: 'Check out: makes one order per shop' })
  checkout(@CurrentUser() u: RequestUser, @Body(new ZodPipe(checkoutSchema)) b: CheckoutData) {
    return this.orders.checkout(u.id, b);
  }

  @Get('orders')
  @RequirePermissions('orders.read.own')
  list(@CurrentUser() u: RequestUser, @Query(new ZodPipe(orderListSchema)) q: OrderListQuery) {
    return this.orders.list({ customerId: u.id }, q, 'customer');
  }

  @Get('orders/:id')
  @RequirePermissions('orders.read.own')
  get(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.orders.get({ id, customerId: u.id }, 'customer');
  }

  @Post('orders/:id/cancel')
  @HttpCode(200)
  @RequirePermissions('orders.read.own')
  cancel(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(orderCancelSchema)) b: { reason: string },
  ) {
    return this.orders.customerCancel(u.id, id, b.reason);
  }

  @Post('orders/:id/items/:itemId/review')
  @RequirePermissions('reviews.write')
  review(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Body(new ZodPipe(reviewSchema)) b: { rating: number; comment?: string },
  ) {
    return this.orders.review(u.id, id, itemId, b);
  }
}
