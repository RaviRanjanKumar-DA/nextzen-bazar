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
exports.AdminShopController = exports.vendorListQuery = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const zod_1 = require("zod");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const coupons_service_1 = require("./coupons.service");
const orders_service_1 = require("./orders.service");
const returns_service_1 = require("./returns.service");
const shop_settings_service_1 = require("./shop-settings.service");
const vendor_controller_1 = require("./vendor.controller");
const vendors_service_1 = require("./vendors.service");
exports.vendorListQuery = zod_1.z.object({
    q: zod_1.z.string().trim().max(100).optional(),
    status: zod_1.z.enum(['pending', 'approved', 'rejected', 'suspended']).optional(),
    page: zod_1.z.coerce.number().int().min(1).default(1),
    pageSize: zod_1.z.coerce.number().int().min(1).max(50).default(20),
});
const blockedBody = zod_1.z.object({ blocked: zod_1.z.boolean() }).strict();
let AdminShopController = class AdminShopController {
    vendors;
    orders;
    settings;
    returns;
    coupons;
    constructor(vendors, orders, settings, returns, coupons) {
        this.vendors = vendors;
        this.orders = orders;
        this.settings = settings;
        this.returns = returns;
        this.coupons = coupons;
    }
    vendorList(q) {
        return this.vendors.adminList(q);
    }
    decide(u, id, b) {
        return this.vendors.decide(u.id, id, b);
    }
    products(q) {
        return this.vendors.products(q.status ? { status: q.status } : {}, q);
    }
    block(id, b) {
        return this.vendors.setBlocked(id, b.blocked);
    }
    orderList(q) {
        return this.orders.list({}, q, 'staff');
    }
    updateOrder(u, id, b) {
        return this.orders.adminUpdate(u.id, id, b);
    }
    returnList(q) {
        return this.returns.list({}, q, 'staff');
    }
    updateReturn(id, b) {
        return this.returns.adminUpdate(id, b);
    }
    couponList() {
        return this.coupons.list();
    }
    addCoupon(b) {
        return this.coupons.save(b);
    }
    editCoupon(id, b) {
        return this.coupons.save(b, id);
    }
    categories() {
        return this.vendors.categories();
    }
    addCategory(b) {
        return this.vendors.saveCategory(b);
    }
    editCategory(id, b) {
        return this.vendors.saveCategory(b, id);
    }
    getSettings() {
        return this.settings.get();
    }
    saveSettings(u, b) {
        return this.settings.update(u.id, b);
    }
};
exports.AdminShopController = AdminShopController;
__decorate([
    (0, common_1.Get)('vendors'),
    (0, decorators_1.RequirePermissions)('kyc.approve'),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(exports.vendorListQuery))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "vendorList", null);
__decorate([
    (0, common_1.Post)('vendors/:id/status'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('kyc.approve'),
    (0, swagger_1.ApiOperation)({ summary: 'Approve, reject or suspend a shop' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.vendorDecisionSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "decide", null);
__decorate([
    (0, common_1.Get)('products'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(vendor_controller_1.productListQuery))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "products", null);
__decorate([
    (0, common_1.Put)('products/:id/blocked'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    (0, swagger_1.ApiOperation)({ summary: 'Take a product off sale, or give it back to the shop' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(blockedBody))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "block", null);
__decorate([
    (0, common_1.Get)('orders'),
    (0, decorators_1.RequirePermissions)('orders.read.all'),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.orderListSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "orderList", null);
__decorate([
    (0, common_1.Post)('orders/:id/status'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.manage.all'),
    (0, swagger_1.ApiOperation)({ summary: 'Cancel an open order, or mark it delivered without the code' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.adminOrderUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "updateOrder", null);
__decorate([
    (0, common_1.Get)('returns'),
    (0, decorators_1.RequirePermissions)('orders.read.all'),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.returnListSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "returnList", null);
__decorate([
    (0, common_1.Post)('returns/:id/status'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.manage.all'),
    (0, swagger_1.ApiOperation)({ summary: 'Allow (also after the shop said no), refuse or finish a return' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.adminReturnUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "updateReturn", null);
__decorate([
    (0, common_1.Get)('coupons'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "couponList", null);
__decorate([
    (0, common_1.Post)('coupons'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.couponInputSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "addCoupon", null);
__decorate([
    (0, common_1.Put)('coupons/:id'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.couponInputSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "editCoupon", null);
__decorate([
    (0, common_1.Get)('categories'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "categories", null);
__decorate([
    (0, common_1.Post)('categories'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.shopCategoryInputSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "addCategory", null);
__decorate([
    (0, common_1.Put)('categories/:id'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.shopCategoryInputSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "editCategory", null);
__decorate([
    (0, common_1.Get)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "getSettings", null);
__decorate([
    (0, common_1.Put)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Commission, delivery fee, cash-on-delivery limit' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.shopSettingsSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AdminShopController.prototype, "saveSettings", null);
exports.AdminShopController = AdminShopController = __decorate([
    (0, swagger_1.ApiTags)('admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('admin/shop'),
    __metadata("design:paramtypes", [vendors_service_1.VendorsService,
        orders_service_1.OrdersService,
        shop_settings_service_1.ShopSettingsService,
        returns_service_1.ReturnsService,
        coupons_service_1.CouponsService])
], AdminShopController);
//# sourceMappingURL=admin-shop.controller.js.map