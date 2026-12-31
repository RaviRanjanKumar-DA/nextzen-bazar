import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  accountListSchema,
  accountPageSchema,
  accountSettingsSchema,
  ledgerEntrySchema,
  PARTNER_TYPES,
  type AccountListQuery,
  type AccountSettings,
  type LedgerEntryData,
  type PartnerType,
} from '@nextzen/shared';
import { CurrentUser, RequirePermissions, type RequestUser } from '../access/decorators';
import { ZodPipe } from '../common/zod.pipe';
import { LedgerService } from './ledger.service';

const Type = () =>
  Param('type', new ParseEnumPipe(Object.fromEntries(PARTNER_TYPES.map((t) => [t, t]))));

@ApiTags('admin')
@ApiBearerAuth()
@Controller('admin/accounts')
export class AdminAccountsController {
  constructor(private readonly ledger: LedgerService) {}

  @Get()
  @RequirePermissions('payouts.manage')
  @ApiOperation({ summary: 'What each shop or worker owes us, or we owe them' })
  list(@Query(new ZodPipe(accountListSchema)) q: AccountListQuery) {
    return this.ledger.list(q);
  }

  @Get('settings')
  @RequirePermissions('payouts.manage')
  settings() {
    return this.ledger.settings();
  }

  @Put('settings')
  @RequirePermissions('settings.manage')
  @ApiOperation({ summary: 'UPI ID that shops and workers pay their commission to' })
  saveSettings(
    @CurrentUser() u: RequestUser,
    @Body(new ZodPipe(accountSettingsSchema)) b: AccountSettings,
  ) {
    return this.ledger.saveSettings(u.id, b);
  }

  @Get(':type/:id')
  @RequirePermissions('payouts.manage')
  account(
    @Type() type: PartnerType,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodPipe(accountPageSchema)) q: { page: number },
  ) {
    return this.ledger.account(type, id, q.page);
  }

  @Post(':type/:id/entries')
  @HttpCode(200)
  @RequirePermissions('payouts.manage')
  @ApiOperation({ summary: 'Write down money received or paid, or a correction' })
  record(
    @CurrentUser() u: RequestUser,
    @Type() type: PartnerType,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(ledgerEntrySchema)) b: LedgerEntryData,
  ) {
    return this.ledger.record(u.id, type, id, b);
  }
}
