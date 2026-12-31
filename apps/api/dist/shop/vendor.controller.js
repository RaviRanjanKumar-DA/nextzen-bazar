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
exports.VendorController = exports.productListQuery = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const zod_1 = require("zod");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const ledger_service_1 = require("../accounts/ledger.service");
const returns_service_1 = require("./returns.service");
const orders_service_1 = require("./orders.service");
const vendors_service_1 = require("./vendors.service");
exports.productListQuery = zod_1.z.object({
    q: zod_1.z.string().trim().max(100).optional(),
    status: zod_1.z.enum(['draft', 'active', 'hidden', 'blocked']).optional(),
    page: zod_1.z.coerce.number().int().min(1).default(1),
    pageSize: zod_1.z.coerce.number().int().min(1).max(50).default(20),
});
const openBody = zod_1.z.object({ isOpen: zod_1.z.boolean() }).strict();
/** The shop owner's side. Every query is limited to the caller's own shop. */
let VendorController = class VendorController {
    vendors;
    orders;
    returns;
    ledger;
    constructor(vendors, orders, returns, ledger) {
        this.vendors = vendors;
        this.orders = orders;
        this.returns = returns;
        this.ledger = ledger;
    }
    mine(u) {
        return this.vendors.mine(u.id);
    }
    apply(u, b) {
        return this.vendors.apply(u.id, b);
    }
    setOpen(u, b) {
        return this.vendors.setOpen(u.id, b.isOpen);
    }
    async stats(u) {
        return this.vendors.stats((await this.vendors.require(u.id)).id);
    }
    async products(u, q) {
        const { id: vendorId } = await this.vendors.require(u.id);
        return this.vendors.products({ vendorId, ...(q.status ? { status: q.status } : {}) }, q);
    }
    async product(u, id) {
        const { id: vendorId } = await this.vendors.require(u.id);
        return this.vendors.product({ id, vendorId });
    }
    async create(u, b) {
        return this.vendors.saveProduct(await this.vendors.require(u.id, true), b);
    }
    async update(u, id, b) {
        return this.vendors.saveProduct(await this.vendors.require(u.id, true), b, id);
    }
    async orderList(u, q) {
        const { id: vendorId } = await this.vendors.require(u.id);
        return this.orders.list({ vendorId }, q, 'vendor');
    }
    async move(u, id, b) {
        return this.orders.vendorUpdate((await this.vendors.require(u.id)).id, u.id, id, b);
    }
    async returnList(u, q) {
        const { id: vendorId } = await this.vendors.require(u.id);
        return this.returns.list({ vendorId }, q, 'vendor');
    }
    async moveReturn(u, id, b) {
        return this.returns.vendorUpdate((await this.vendors.require(u.id)).id, id, b);
    }
    async account(u, q) {
        return this.ledger.account('vendor', (await this.vendors.require(u.id)).id, q.page);
    }
    async setUpi(u, b) {
        return this.ledger.setUpi('vendor', (await this.vendors.require(u.id)).id, b.upiId);
    }
};
exports.VendorController = VendorController;
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({ summary: 'My shop or application (vendor: null if none)' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], VendorController.prototype, "mine", null);
__decorate([
    (0, common_1.Put)(),
    (0, decorators_1.RequirePermissions)('profile.manage.own'),
    (0, swagger_1.ApiOperation)({ summary: 'Apply to sell, or update my shop details' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.vendorProfileSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], VendorController.prototype, "apply", null);
__decorate([
    (0, common_1.Put)('open'),
    (0, decorators_1.RequirePermissions)('catalog.manage.own'),
    (0, swagger_1.ApiOperation)({ summary: 'Start or stop taking orders' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(openBody))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], VendorController.prototype, "setOpen", null);
__decorate([
    (0, common_1.Get)('stats'),
    (0, decorators_1.RequirePermissions)('orders.read.vendor'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "stats", null);
__decorate([
    (0, common_1.Get)('products'),
    (0, decorators_1.RequirePermissions)('catalog.manage.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Query)(new zod_pipe_1.ZodPipe(exports.productListQuery))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "products", null);
__decorate([
    (0, common_1.Get)('products/:id'),
    (0, decorators_1.RequirePermissions)('catalog.manage.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "product", null);
__decorate([
    (0, common_1.Post)('products'),
    (0, decorators_1.RequirePermissions)('catalog.manage.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.productInputSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "create", null);
__decorate([
    (0, common_1.Put)('products/:id'),
    (0, decorators_1.RequirePermissions)('catalog.manage.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.productInputSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "update", null);
__decorate([
    (0, common_1.Get)('orders'),
    (0, decorators_1.RequirePermissions)('orders.read.vendor'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.orderListSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "orderList", null);
__decorate([
    (0, common_1.Post)('orders/:id/status'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.fulfil.vendor'),
    (0, swagger_1.ApiOperation)({ summary: 'Accept, pack, send out, deliver (with the customer’s code) or reject' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.vendorOrderUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "move", null);
__decorate([
    (0, common_1.Get)('returns'),
    (0, decorators_1.RequirePermissions)('orders.read.vendor'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.returnListSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "returnList", null);
__decorate([
    (0, common_1.Post)('returns/:id/status'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.fulfil.vendor'),
    (0, swagger_1.ApiOperation)({ summary: 'Accept or refuse a return, or finish it with the customer’s code' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.vendorReturnUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "moveReturn", null);
__decorate([
    (0, common_1.Get)('account'),
    (0, decorators_1.RequirePermissions)('payouts.read.own'),
    (0, swagger_1.ApiOperation)({ summary: 'What I owe, what I am owed, and every line of it' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.accountPageSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "account", null);
__decorate([
    (0, common_1.Put)('account/upi'),
    (0, decorators_1.RequirePermissions)('payouts.read.own'),
    (0, swagger_1.ApiOperation)({ summary: 'UPI ID my money is sent to' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.partnerUpiSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], VendorController.prototype, "setUpi", null);
exports.VendorController = VendorController = __decorate([
    (0, swagger_1.ApiTags)('vendor'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('vendor'),
    __metadata("design:paramtypes", [vendors_service_1.VendorsService,
        orders_service_1.OrdersService,
        returns_service_1.ReturnsService,
        ledger_service_1.LedgerService])
], VendorController);
//# sourceMappingURL=vendor.controller.js.map