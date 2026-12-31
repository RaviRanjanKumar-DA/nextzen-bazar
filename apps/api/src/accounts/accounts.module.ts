import { Module } from '@nestjs/common';
import { AdminAccountsController } from './accounts.controller';
import { LedgerService } from './ledger.service';

/** Commission, coupon money and payments between us and the shops and workers. */
@Module({
  controllers: [AdminAccountsController],
  providers: [LedgerService],
  exports: [LedgerService],
})
export class AccountsModule {}
