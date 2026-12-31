"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.OrdersController = exports.ShopController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const zod_1 = require("zod");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const cart_service_1 = require("./cart.service");
const catalog_service_1 = require("./catalog.service");
const coupons_service_1 = require("./coupons.service");
const orders_service_1 = require("./orders.service");
const returns_service_1 = require("./returns.service");
const quoteQuery = zod_1.z.object({ city: zod_1.z.string().max(60) });
const myQuoteQuery = quoteQuery.extend({ coupon: shared_1.couponCodeSchema.optional() });
/** Pages are rendered by the web server, so many customers share its one IP address. */
const BROWSE = { limit: 3000, windowSec: 60 };
let ShopController = class ShopController {
    catalog;
    cart;
    coupons;
    constructor(catalog, cart, coupons) {
        this.catalog = catalog;
        this.cart = cart;
        this.coupons = coupons;
    }
    categories() {
        return this.catalog.categories();
    }
    products(q) {
        return this.catalog.products(q);
    }
    product(slug) {
        return this.catalog.product(slug);
    }
    store(slug) {
        return this.catalog.shop(slug);
    }
    openCoupons() {
        return this.coupons.open();
    }
    sitemap() {
        return this.catalog.sitemap();
    }
    quote(q, b) {
        return this.cart.quote(b.items, q.city);
    }
};
exports.ShopController = ShopController;
__decorate([
    (0, common_1.Get)('categories'),
    (0, swagger_1.ApiOperation)({ summary: 'Categories on sale' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ShopController.prototype, "categories", null);
__decorate([
    (0, common_1.Get)('products'),
    (0, swagger_1.ApiOperation)({ summary: 'Search and filter products sold in a city' }),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.productQuerySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ShopController.prototype, "products", null);
__decorate([
    (0, common_1.Get)('products/:slug'),
    __param(0, (0, common_1.Param)('slug')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ShopController.prototype, "product", null);
__decorate([
    (0, common_1.Get)('stores/:slug'),
    (0, swagger_1.ApiOperation)({ summary: 'A shop: name, address and licence numbers' }),
    __param(0, (0, common_1.Param)('slug')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], ShopController.prototype, "store", null);
__decorate([
    (0, common_1.Get)('coupons'),
    (0, swagger_1.ApiOperation)({ summary: 'Coupons open to everyone right now' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ShopController.prototype, "openCoupons", null);
__decorate([
    (0, common_1.Get)('sitemap'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ShopController.prototype, "sitemap", null);
__decorate([
    (0, common_1.Post)('quote'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RateLimit)({ limit: 120, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({
        summary: 'Price a cart for a city: totals, delivery, problems. No login needed.',
    }),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(quoteQuery))),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.cartSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ShopController.prototype, "quote", null);
exports.ShopController = ShopController = __decorate([
    (0, swagger_1.ApiTags)('shop'),
    (0, decorators_1.Public)(),
    (0, decorators_1.RateLimit)(BROWSE),
    (0, common_1.Controller)('shop'),
    __metadata("design:paramtypes", [catalog_service_1.CatalogService,
        cart_service_1.CartService,
        coupons_service_1.CouponsService])
], ShopController);
let OrdersController = class OrdersController {
    cart;
    orders;
    returns;
    constructor(cart, orders, returns) {
        this.cart = cart;
        this.orders = orders;
        this.returns = returns;
    }
    getCart(u) {
        return this.cart.get(u.id);
    }
    putCart(u, b) {
        return this.cart.replace(u.id, b.items);
    }
    mergeCart(u, b) {
        return this.cart.merge(u.id, b.items);
    }
    quote(u, q, b) {
        const ask = q.coupon ? { code: q.coupon, customerId: u.id } : undefined;
        return this.cart.quote(b.items, q.city, ask);
    }
    checkout(u, b) {
        return this.orders.checkout(u.id, b);
    }
    list(u, q) {
        return this.orders.list({ customerId: u.id }, q, 'customer');
    }
    get(u, id) {
        return this.orders.get({ id, customerId: u.id }, 'customer');
    }
    cancel(u, id, b) {
        return this.orders.customerCancel(u.id, id, b.reason);
    }
    askReturn(u, id, b) {
        return this.returns.request(u.id, id, b);
    }
    cancelReturn(u, id, returnId) {
        return this.returns.cancel(u.id, id, returnId);
    }
    review(u, id, itemId, b) {
        return this.orders.review(u.id, id, itemId, b);
    }
};
exports.OrdersController = OrdersController;
__decorate([
    (0, common_1.Get)('cart'),
    (0, decorators_1.RequirePermissions)('orders.create'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "getCart", null);
__decorate([
    (0, common_1.Put)('cart'),
    (0, decorators_1.RequirePermissions)('orders.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Replace my saved cart' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.cartSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "putCart", null);
__decorate([
    (0, common_1.Post)('cart/merge'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Add a guest cart to my saved cart (on login)' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.cartSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "mergeCart", null);
__decorate([
    (0, common_1.Post)('cart/quote'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.create'),
    (0, decorators_1.RateLimit)({ limit: 60, windowSec: 60 }) // also slows down guessing codes
    ,
    (0, swagger_1.ApiOperation)({ summary: 'Price a cart with my coupon' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Query)(new zod_pipe_1.ZodPipe(myQuoteQuery))),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.cartSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, void 0, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "quote", null);
__decorate([
    (0, common_1.Post)('orders'),
    (0, decorators_1.RequirePermissions)('orders.create'),
    (0, decorators_1.RateLimit)({ limit: 30, windowSec: 60 }) // many phones share one mobile-network IP
    ,
    (0, swagger_1.ApiOperation)({ summary: 'Check out: makes one order per shop' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.checkoutSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "checkout", null);
__decorate([
    (0, common_1.Get)('orders'),
    (0, decorators_1.RequirePermissions)('orders.read.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.orderListSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "list", null);
__decorate([
    (0, common_1.Get)('orders/:id'),
    (0, decorators_1.RequirePermissions)('orders.read.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "get", null);
__decorate([
    (0, common_1.Post)('orders/:id/cancel'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.read.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.orderCancelSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "cancel", null);
__decorate([
    (0, common_1.Post)('orders/:id/returns'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.read.own'),
    (0, swagger_1.ApiOperation)({ summary: 'Ask to send items back' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.returnRequestSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "askReturn", null);
__decorate([
    (0, common_1.Post)('orders/:id/returns/:returnId/cancel'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.read.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)('returnId', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "cancelReturn", null);
__decorate([
    (0, common_1.Post)('orders/:id/items/:itemId/review'),
    (0, decorators_1.RequirePermissions)('reviews.write'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)('itemId', common_1.ParseUUIDPipe)),
    __param(3, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.reviewSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "review", null);
exports.OrdersController = OrdersController = __decorate([
    (0, swagger_1.ApiTags)('orders'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [cart_service_1.CartService,
        orders_service_1.OrdersService,
        returns_service_1.ReturnsService])
], OrdersController);
//# sourceMappingURL=shop.controller.js.map