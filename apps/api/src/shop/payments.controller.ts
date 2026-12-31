import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  paymentConfirmSchema,
  refundDoneSchema,
  refundListSchema,
  type PaymentConfirm,
  type RefundListQuery,
} from '@nextzen/shared';
import type { Request } from 'express';
import {
  CurrentUser,
  Public,
  RateLimit,
  RequirePermissions,
  type RequestUser,
} from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { RefundsService } from '../payments/refunds.service';
import { CheckoutPaymentsService } from './checkout-payments.service';

@ApiTags('payments')
@ApiBearerAuth()
@Controller()
export class PaymentsController {
  constructor(
    private readonly payments: CheckoutPaymentsService,
    private readonly refunds: RefundsService,
  ) {}

  @Post('orders/:id/pay')
  @HttpCode(200)
  @RequirePermissions('orders.create')
  @ApiOperation({ summary: 'Open the online payment for this order’s checkout' })
  start(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.payments.start(u.id, id);
  }

  @Post('orders/:id/pay/confirm')
  @HttpCode(200)
  @RequirePermissions('orders.create')
  confirm(
    @CurrentUser() u: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(paymentConfirmSchema)) b: PaymentConfirm,
  ) {
    return this.payments.confirm(u.id, id, b);
  }

  @Post('orders/:id/pay/mock')
  @HttpCode(200)
  @RequirePermissions('orders.create')
  @ApiOperation({ summary: 'Pretend to pay (development only; 404 with a real payment company)' })
  mock(@CurrentUser() u: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.payments.mockPay(u.id, id);
  }

  @Post('payments/webhook')
  @Public()
  @HttpCode(200)
  @RateLimit({ limit: 600, windowSec: 60 })
  @ApiOperation({ summary: 'Messages from Razorpay, checked by their signature' })
  webhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') signature: string | undefined,
  ) {
    return this.payments.webhook(req.rawBody, signature ?? '');
  }

  @Get('admin/payments/setup')
  @RequirePermissions('orders.read.all')
  setup() {
    return this.refunds.setup();
  }

  @Get('admin/payments/refunds')
  @RequirePermissions('orders.read.all')
  list(@Query(new ZodPipe(refundListSchema)) q: RefundListQuery) {
    return this.refunds.list(q);
  }

  @Post('admin/payments/refunds/:id/retry')
  @HttpCode(200)
  @RequirePermissions('payouts.manage')
  retry(@Param('id', ParseUUIDPipe) id: string) {
    return this.refunds.retry(id);
  }

  @Post('admin/payments/refunds/:id/done')
  @HttpCode(200)
  @RequirePermissions('payouts.manage')
  @ApiOperation({ summary: 'A failed refund was paid back another way' })
  done(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(refundDoneSchema)) b: { reference: string },
  ) {
    return this.refunds.markDone(id, b.reference);
  }
}
