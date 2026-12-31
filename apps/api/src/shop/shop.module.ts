import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/accounts.module';
import { AdminShopController } from './admin-shop.controller';
import { CartService } from './cart.service';
import { CatalogService } from './catalog.service';
import { CouponsService } from './coupons.service';
import { OrdersService } from './orders.service';
import { ReturnsService } from './returns.service';
import { ShopSettingsService } from './shop-settings.service';
import { OrdersController, ShopController } from './shop.controller';
import { VendorController } from './vendor.controller';
import { VendorsService } from './vendors.service';

/** The marketplace: catalogue, cart, orders, shop owners and the staff controls for them. */
@Module({
  imports: [AccountsModule],
  controllers: [ShopController, OrdersController, VendorController, AdminShopController],
  providers: [
    CatalogService,
    CartService,
    CouponsService,
    OrdersService,
    ReturnsService,
    VendorsService,
    ShopSettingsService,
  ],
})
export class ShopModule {}
