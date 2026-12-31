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
  accountPageSchema,
  orderListSchema,
  partnerUpiSchema,
  productInputSchema,
  returnListSchema,
  vendorOrderUpdateSchema,
  vendorProfileSchema,
  vendorReturnUpdateSchema,
  type OrderListQuery,
  type ProductData,
  type ReturnListQuery,
  type VendorOrderUpdate,
  type VendorProfile,
  type VendorReturnUpdate,
} from '@nextzen/shared';
import { z } from 'zod';
import { CurrentUser, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { LedgerService } from '../accounts/ledger.service';
import { ReturnsService } from './returns.service';
import { OrdersService } from './orders.service';
import { VendorsService } from './vendors.service';

export const productListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['draft', 'active', 'hidden', 'blocked']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type ProductListQuery = z.output<typeof productListQuery>;
const openBody = z.object({ isOpen: z.boolean() }).strict();

/** The shop owner's side. Every query is limited to the caller's own shop. */
@ApiTags('vendor')
@ApiBearerAuth()
@Controller('vendor')
export class VendorController {
  constructor(
    private readonly vendors: VendorsService,
    private readonly orders: OrdersService,
    private readonly returns: ReturnsService,
    private readonly ledger: LedgerService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'My shop or application (vendor: null if none)' })
  mine(@CurrentUser() u: RequestUser) {
    return this.vendors.mine(u.id);
  }

  @Put()
  @RequirePermissions('profile.manage.own')
  @ApiOperation({ summary: 'Apply to sell, or update my shop details' })
  apply(@CurrentUser() u: RequestUser, @Body(new ZodPipe(vendorProfileSchema)) b: VendorProfile) {
    return this.vendors.apply(u.id, b);
  }

  @Put('open')
  @RequirePermissions('catalog.manage.own')
  @ApiOperation({ summary: 'Start or stop taking orders' })
  setOpen(@CurrentUser() u: RequestUser, @Body(new ZodPipe(openBody)) b: { isOpen: boolean }) {
    return this.vendors.setOpen(u.id, b.isOpen);
  }

  @Get('stats')
  @RequirePermissions('orders.read.vendor')
  async stats(@CurrentUser() u: RequestUser) {
    return this.vendors.stats((await this.vendors.require(u.id)).id);
  }

  @Get('products')
  @RequirePermissions('catalog.manage.own')
  async products(
    @CurrentUser() u: RequestUser,
    @Query(new ZodPipe(productListQuery)) q: ProductListQuery,
  ) {
    const { id: vendorId } = await this.vendors.require(u.id);
    return this.vendors.products({ vendorId, ...(q.status ? { status: q.status } : {}) }, q);
  }

  @Get('products/:id')
  @RequirePermissions('catalog.manage.own')
  async product(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    const { id: vendorId } = await this.vendors.require(u.id);
    return this.vendors.product({ id, vendorId });
  }

  @Post('products')
  @RequirePermissions('catalog.manage.own')
  async create(
    @CurrentUser() u: RequestUser,
    @Body(new ZodPipe(productInputSchema)) b: ProductData,
  ) {
    return this.vendors.saveProduct(await this.vendors.require(u.id, true), b);
  }

  @Put('products/:id')
  @RequirePermissions('catalog.manage.own')
  async update(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(productInputSchema)) b: ProductData,
  ) {
    return this.vendors.saveProduct(await this.vendors.require(u.id, true), b, id);
  }

  @Get('orders')
  @RequirePermissions('orders.read.vendor')
  async orderList(
    @CurrentUser() u: RequestUser,
    @Query(new ZodPipe(orderListSchema)) q: OrderListQuery,
  ) {
    const { id: vendorId } = await this.vendors.require(u.id);
    return this.orders.list({ vendorId }, q, 'vendor');
  }

  @Post('orders/:id/status')
  @HttpCode(200)
  @RequirePermissions('orders.fulfil.vendor')
  @ApiOperation({ summary: 'Accept, pack, send out, deliver (with the customer’s code) or reject' })
  async move(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(vendorOrderUpdateSchema)) b: VendorOrderUpdate,
  ) {
    return this.orders.vendorUpdate((await this.vendors.require(u.id)).id, u.id, id, b);
  }

  @Get('returns')
  @RequirePermissions('orders.read.vendor')
  async returnList(
    @CurrentUser() u: RequestUser,
    @Query(new ZodPipe(returnListSchema)) q: ReturnListQuery,
  ) {
    const { id: vendorId } = await this.vendors.require(u.id);
    return this.returns.list({ vendorId }, q, 'vendor');
  }

  @Post('returns/:id/status')
  @HttpCode(200)
  @RequirePermissions('orders.fulfil.vendor')
  @ApiOperation({ summary: 'Accept or refuse a return, or finish it with the customer’s code' })
  async moveReturn(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(vendorReturnUpdateSchema)) b: VendorReturnUpdate,
  ) {
    return this.returns.vendorUpdate((await this.vendors.require(u.id)).id, id, b);
  }

  @Get('account')
  @RequirePermissions('payouts.read.own')
  @ApiOperation({ summary: 'What I owe, what I am owed, and every line of it' })
  async account(
    @CurrentUser() u: RequestUser,
    @Query(new ZodPipe(accountPageSchema)) q: { page: number },
  ) {
    return this.ledger.account('vendor', (await this.vendors.require(u.id)).id, q.page);
  }

  @Put('account/upi')
  @RequirePermissions('payouts.read.own')
  @ApiOperation({ summary: 'UPI ID my money is sent to' })
  async setUpi(
    @CurrentUser() u: RequestUser,
    @Body(new ZodPipe(partnerUpiSchema)) b: { upiId: string },
  ) {
    return this.ledger.setUpi('vendor', (await this.vendors.require(u.id)).id, b.upiId);
  }
}
