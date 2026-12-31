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
exports.AdminDirectoryController = exports.MyListingsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const owner_listings_service_1 = require("./owner-listings.service");
/** "Add your shop": a free listing in the city search. Gives no selling rights. */
let MyListingsController = class MyListingsController {
    listings;
    constructor(listings) {
        this.listings = listings;
    }
    mine(u) {
        return this.listings.mine(u.id);
    }
    options() {
        return this.listings.options();
    }
    add(u, b) {
        return this.listings.save(u.id, b);
    }
    edit(u, id, b) {
        return this.listings.save(u.id, b, id);
    }
    remove(u, id) {
        return this.listings.remove(u.id, id);
    }
};
exports.MyListingsController = MyListingsController;
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({ summary: 'Listings I added, with their approval status' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MyListingsController.prototype, "mine", null);
__decorate([
    (0, common_1.Get)('options'),
    (0, swagger_1.ApiOperation)({ summary: 'Cities, areas and categories for the form' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], MyListingsController.prototype, "options", null);
__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RateLimit)({ limit: 20, windowSec: 3600 }),
    (0, decorators_1.RequirePermissions)('profile.manage.own'),
    (0, swagger_1.ApiOperation)({ summary: 'Add a free listing; public after staff approve it' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.ownListingSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MyListingsController.prototype, "add", null);
__decorate([
    (0, common_1.Put)(':id'),
    (0, decorators_1.RateLimit)({ limit: 40, windowSec: 3600 }),
    (0, decorators_1.RequirePermissions)('profile.manage.own'),
    (0, swagger_1.ApiOperation)({ summary: 'Correct my listing; it is checked again' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.ownListingSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], MyListingsController.prototype, "edit", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, common_1.HttpCode)(204),
    (0, swagger_1.ApiOperation)({ summary: 'Delete my listing' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MyListingsController.prototype, "remove", null);
exports.MyListingsController = MyListingsController = __decorate([
    (0, swagger_1.ApiTags)('directory'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('my/listings'),
    __metadata("design:paramtypes", [owner_listings_service_1.OwnerListingsService])
], MyListingsController);
let AdminDirectoryController = class AdminDirectoryController {
    listings;
    constructor(listings) {
        this.listings = listings;
    }
    list(q) {
        return this.listings.adminList(q);
    }
    decide(id, b) {
        return this.listings.decide(id, b);
    }
};
exports.AdminDirectoryController = AdminDirectoryController;
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({ summary: 'Directory listings by status, oldest waiting first' }),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.directoryAdminQuerySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdminDirectoryController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(':id/status'),
    (0, common_1.HttpCode)(200),
    (0, swagger_1.ApiOperation)({ summary: 'Approve, reject or hide a listing' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.directoryDecisionSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], AdminDirectoryController.prototype, "decide", null);
exports.AdminDirectoryController = AdminDirectoryController = __decorate([
    (0, swagger_1.ApiTags)('admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, decorators_1.RequirePermissions)('catalog.manage.all'),
    (0, common_1.Controller)('admin/directory'),
    __metadata("design:paramtypes", [owner_listings_service_1.OwnerListingsService])
], AdminDirectoryController);
//# sourceMappingURL=owner-listings.controller.js.map