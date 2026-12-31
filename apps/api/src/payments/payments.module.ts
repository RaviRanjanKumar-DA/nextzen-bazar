import { Module } from '@nestjs/common';
import { ENV, type Env } from '../config/env';
import { makeProvider, PAYMENT_PROVIDER } from './provider';
import { RefundsService } from './refunds.service';

/** The payment company (Razorpay, or a pretend one) and refunds through it. */
@Module({
  providers: [
    { provide: PAYMENT_PROVIDER, useFactory: (env: Env) => makeProvider(env), inject: [ENV] },
    RefundsService,
  ],
  exports: [PAYMENT_PROVIDER, RefundsService],
})
export class PaymentsModule {}
