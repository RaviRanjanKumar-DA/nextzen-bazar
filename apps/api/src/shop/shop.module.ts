import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { PaymentsModule } from '../payments/payments.module';
import { AdminShopController } from './admin-shop.controller';
import { CartService } from './cart.service';
import { CatalogService } from './catalog.service';
import { CheckoutPaymentsService } from './checkout-payments.service';
import { PaymentsController } from './payments.controller';
import { CouponsService } from './coupons.service';
import { OrdersService } from './orders.service';
import { ReturnsService } from './returns.service';
import { ShopSettingsService } from './shop-settings.service';
import { OrdersController, ShopController } from './shop.controller';
import { VendorController } from './vendor.controller';
import { VendorsService } from './vendors.service';

/** The marketplace: catalogue, cart, orders, shop owners and the staff controls for them. */
@Module({
  imports: [AccountsModule, PaymentsModule],
  controllers: [
    ShopController,
    OrdersController,
    VendorController,
    AdminShopController,
    PaymentsController,
  ],
  providers: [
    CatalogService,
    CartService,
    CouponsService,
    CheckoutPaymentsService,
    OrdersService,
    ReturnsService,
    VendorsService,
    ShopSettingsService,
  ],
})
export class ShopModule {}
