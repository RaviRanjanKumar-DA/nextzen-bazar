"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ShopModule = void 0;
const common_1 = require("@nestjs/common");
const accounts_module_1 = require("../accounts/accounts.module");
const payments_module_1 = require("../payments/payments.module");
const admin_shop_controller_1 = require("./admin-shop.controller");
const cart_service_1 = require("./cart.service");
const catalog_service_1 = require("./catalog.service");
const checkout_payments_service_1 = require("./checkout-payments.service");
const payments_controller_1 = require("./payments.controller");
const coupons_service_1 = require("./coupons.service");
const orders_service_1 = require("./orders.service");
const returns_service_1 = require("./returns.service");
const shop_settings_service_1 = require("./shop-settings.service");
const shop_controller_1 = require("./shop.controller");
const vendor_controller_1 = require("./vendor.controller");
const vendors_service_1 = require("./vendors.service");
/** The marketplace: catalogue, cart, orders, shop owners and the staff controls for them. */
let ShopModule = class ShopModule {
};
exports.ShopModule = ShopModule;
exports.ShopModule = ShopModule = __decorate([
    (0, common_1.Module)({
        imports: [accounts_module_1.AccountsModule, payments_module_1.PaymentsModule],
        controllers: [
            shop_controller_1.ShopController,
            shop_controller_1.OrdersController,
            vendor_controller_1.VendorController,
            admin_shop_controller_1.AdminShopController,
            payments_controller_1.PaymentsController,
        ],
        providers: [
            catalog_service_1.CatalogService,
            cart_service_1.CartService,
            coupons_service_1.CouponsService,
            checkout_payments_service_1.CheckoutPaymentsService,
            orders_service_1.OrdersService,
            returns_service_1.ReturnsService,
            vendors_service_1.VendorsService,
            shop_settings_service_1.ShopSettingsService,
        ],
    })
], ShopModule);
//# sourceMappingURL=shop.module.js.map