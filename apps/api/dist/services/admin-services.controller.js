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
exports.AdminServicesController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const zod_1 = require("zod");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const admin_shop_controller_1 = require("../shop/admin-shop.controller");
const bookings_service_1 = require("./bookings.service");
const providers_service_1 = require("./providers.service");
const service_catalog_service_1 = require("./service-catalog.service");
/** `photo=1`: only those with a photo that waits for our check. */
const workerListQuery = admin_shop_controller_1.vendorListQuery.extend({ photo: zod_1.z.literal('1').optional() });
let AdminServicesController = class AdminServicesController {
    catalog;
    providers;
    bookings;
    constructor(catalog, providers, bookings) {
        this.catalog = catalog;
        this.providers = providers;
        this.bookings = bookings;
    }
    providerList(q) {
        return this.providers.adminList(q);
    }
    decide(u, id, b) {
        return this.providers.decide(u.id, id, b);
    }
    photo(id, b) {
        return this.providers.decidePhoto(id, b);
    }
    skills(id, b) {
        return this.providers.adminSkills(id, b.categoryIds);
    }
    bookingList(q) {
        return this.bookings.list({}, q, 'staff');
    }
    workers(id) {
        return this.bookings.workersFor(id);
    }
    updateBooking(u, id, b) {
        return this.bookings.adminUpdate(u.id, id, b);
    }
    list() {
        return this.catalog.adminList();
    }
    addCategory(b) {
        return this.catalog.saveCategory(b);
    }
    editCategory(id, b) {
        return this.catalog.saveCategory(b, id);
    }
    addService(b) {
        return this.catalog.saveService(b);
    }
    editService(id, b) {
        return this.catalog.saveService(b, id);
    }
    getSettings() {
        return this.catalog.settings();
    }
    saveSettings(u, b) {
        return this.catalog.saveSettings(u.id, b);
    }
};
exports.AdminServicesController = AdminServicesController;
__decorate([
    (0, common_1.Get)('providers'),
    (0, decorators_1.RequirePermissions)('kyc.approve'),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(workerListQuery))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [void 0]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "providerList", null);
__decorate([
    (0, common_1.Post)('providers/:id/status'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('kyc.approve'),
    (0, swagger_1.ApiOperation)({ summary: 'Approve (after the ID check), reject or suspend a worker' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.providerDecisionSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "decide", null);
__decorate([
    (0, common_1.Post)('providers/:id/photo'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('kyc.approve'),
    (0, swagger_1.ApiOperation)({ summary: 'The photo shows the same person as the ID, or ask for another one' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.photoDecisionSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "photo", null);
__decorate([
    (0, common_1.Put)('providers/:id/skills'),
    (0, decorators_1.RequirePermissions)('kyc.approve'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.skillsSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "skills", null);
__decorate([
    (0, common_1.Get)('bookings'),
    (0, decorators_1.RequirePermissions)('orders.read.all'),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.bookingListSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "bookingList", null);
__decorate([
    (0, common_1.Get)('bookings/:id/workers'),
    (0, decorators_1.RequirePermissions)('orders.manage.all'),
    (0, swagger_1.ApiOperation)({ summary: 'Workers who are free to do this booking' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "workers", null);
__decorate([
    (0, common_1.Post)('bookings/:id/status'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.manage.all'),
    (0, swagger_1.ApiOperation)({ summary: 'Assign a worker, cancel, or mark finished without the code' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.adminBookingUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "updateBooking", null);
__decorate([
    (0, common_1.Get)('catalog'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('categories'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.categoryInputSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "addCategory", null);
__decorate([
    (0, common_1.Put)('categories/:id'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.categoryInputSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "editCategory", null);
__decorate([
    (0, common_1.Post)('items'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.serviceInputSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "addService", null);
__decorate([
    (0, common_1.Put)('items/:id'),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.serviceInputSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "editService", null);
__decorate([
    (0, common_1.Get)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "getSettings", null);
__decorate([
    (0, common_1.Put)('settings'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Commission, working hours and notice time' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.serviceSettingsSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AdminServicesController.prototype, "saveSettings", null);
exports.AdminServicesController = AdminServicesController = __decorate([
    (0, swagger_1.ApiTags)('admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('admin/services'),
    __metadata("design:paramtypes", [service_catalog_service_1.ServiceCatalogService,
        providers_service_1.ProvidersService,
        bookings_service_1.BookingsService])
], AdminServicesController);
//# sourceMappingURL=admin-services.controller.js.map