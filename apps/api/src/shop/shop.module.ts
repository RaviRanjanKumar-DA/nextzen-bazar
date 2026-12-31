import { Module } from '@nestjs/common';
import { AdminShopController } from './admin-shop.controller';
import { CartService } from './cart.service';
import { CatalogService } from './catalog.service';
import { OrdersService } from './orders.service';
import { ShopSettingsService } from './shop-settings.service';
import { OrdersController, ShopController } from './shop.controller';
import { VendorController } from './vendor.controller';
import { VendorsService } from './vendors.service';

/** The marketplace: catalogue, cart, orders, shop owners and the staff controls for them. */
@Module({
  controllers: [ShopController, OrdersController, VendorController, AdminShopController],
  providers: [CatalogService, CartService, OrdersService, VendorsService, ShopSettingsService],
})
export class ShopModule {}
