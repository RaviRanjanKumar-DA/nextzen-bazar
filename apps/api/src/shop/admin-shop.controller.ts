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
  adminOrderUpdateSchema,
  adminReturnUpdateSchema,
  couponInputSchema,
  orderListSchema,
  returnListSchema,
  shopCategoryInputSchema,
  shopSettingsSchema,
  vendorDecisionSchema,
  type AdminOrderUpdate,
  type AdminReturnUpdate,
  type CouponData,
  type OrderListQuery,
  type ReturnListQuery,
  type ShopCategoryInput,
  type ShopSettings,
  type VendorDecision,
} from '@nextzen/shared';
import { z } from 'zod';
import { CurrentUser, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { CouponsService } from './coupons.service';
import { OrdersService } from './orders.service';
import { ReturnsService } from './returns.service';
import { ShopSettingsService } from './shop-settings.service';
import { productListQuery, type ProductListQuery } from './vendor.controller';
import { VendorsService } from './vendors.service';

export const vendorListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['pending', 'approved', 'rejected', 'suspended']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type VendorListQuery = z.output<typeof vendorListQuery>;
const blockedBody = z.object({ blocked: z.boolean() }).strict();

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/shop')
export class AdminShopController {
  constructor(
    private readonly vendors: VendorsService,
    private readonly orders: OrdersService,
    private readonly settings: ShopSettingsService,
    private readonly returns: ReturnsService,
    private readonly coupons: CouponsService,
  ) {}

  @Get('vendors')
  @RequirePermissions('kyc.approve')
  vendorList(@Query(new ZodPipe(vendorListQuery)) q: VendorListQuery) {
    return this.vendors.adminList(q);
  }

  @Post('vendors/:id/status')
  @HttpCode(200)
  @RequirePermissions('kyc.approve')
  @ApiOperation({ summary: 'Approve, reject or suspend a shop' })
  decide(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(vendorDecisionSchema)) b: VendorDecision,
  ) {
    return this.vendors.decide(u.id, id, b);
  }

  @Get('products')
  @RequirePermissions('catalog.manage.all')
  products(@Query(new ZodPipe(productListQuery)) q: ProductListQuery) {
    return this.vendors.products(q.status ? { status: q.status } : {}, q);
  }

  @Put('products/:id/blocked')
  @RequirePermissions('catalog.manage.all')
  @ApiOperation({ summary: 'Take a product off sale, or give it back to the shop' })
  block(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(blockedBody)) b: { blocked: boolean },
  ) {
    return this.vendors.setBlocked(id, b.blocked);
  }

  @Get('orders')
  @RequirePermissions('orders.read.all')
  orderList(@Query(new ZodPipe(orderListSchema)) q: OrderListQuery) {
    return this.orders.list({}, q, 'staff');
  }

  @Post('orders/:id/status')
  @HttpCode(200)
  @RequirePermissions('orders.manage.all')
  @ApiOperation({ summary: 'Cancel an open order, or mark it delivered without the code' })
  updateOrder(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(adminOrderUpdateSchema)) b: AdminOrderUpdate,
  ) {
    return this.orders.adminUpdate(u.id, id, b);
  }

  @Get('returns')
  @RequirePermissions('orders.read.all')
  returnList(@Query(new ZodPipe(returnListSchema)) q: ReturnListQuery) {
    return this.returns.list({}, q, 'staff');
  }

  @Post('returns/:id/status')
  @HttpCode(200)
  @RequirePermissions('orders.manage.all')
  @ApiOperation({ summary: 'Allow (also after the shop said no), refuse or finish a return' })
  updateReturn(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(adminReturnUpdateSchema)) b: AdminReturnUpdate,
  ) {
    return this.returns.adminUpdate(id, b);
  }

  @Get('coupons')
  @RequirePermissions('catalog.manage.all')
  couponList() {
    return this.coupons.list();
  }

  @Post('coupons')
  @RequirePermissions('catalog.manage.all')
  addCoupon(@Body(new ZodPipe(couponInputSchema)) b: CouponData) {
    return this.coupons.save(b);
  }

  @Put('coupons/:id')
  @RequirePermissions('catalog.manage.all')
  editCoupon(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(couponInputSchema)) b: CouponData,
  ) {
    return this.coupons.save(b, id);
  }

  @Get('categories')
  @RequirePermissions('catalog.manage.all')
  categories() {
    return this.vendors.categories();
  }

  @Post('categories')
  @RequirePermissions('catalog.manage.all')
  addCategory(@Body(new ZodPipe(shopCategoryInputSchema)) b: Required<ShopCategoryInput>) {
    return this.vendors.saveCategory(b);
  }

  @Put('categories/:id')
  @RequirePermissions('catalog.manage.all')
  editCategory(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(shopCategoryInputSchema)) b: Required<ShopCategoryInput>,
  ) {
    return this.vendors.saveCategory(b, id);
  }

  @Get('settings')
  @RequirePermissions('settings.manage')
  getSettings() {
    return this.settings.get();
  }

  @Put('settings')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'Commission, delivery fee, cash-on-delivery limit' })
  saveSettings(
    @CurrentUser() u: RequestUser,
    @Body(new ZodPipe(shopSettingsSchema)) b: ShopSettings,
  ) {
    return this.settings.update(u.id, b);
  }
}
