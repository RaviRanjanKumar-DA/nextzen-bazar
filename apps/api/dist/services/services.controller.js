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
exports.BookingsController = exports.ServicesController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const zod_1 = require("zod");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const bookings_service_1 = require("./bookings.service");
const service_catalog_service_1 = require("./service-catalog.service");
const cityQuery = zod_1.z.object({ city: zod_1.z.string().max(60) });
let ServicesController = class ServicesController {
    catalog;
    bookings;
    constructor(catalog, bookings) {
        this.catalog = catalog;
        this.bookings = bookings;
    }
    categories(q) {
        return this.catalog.categories(q.city);
    }
    category(slug, q) {
        return this.catalog.category(slug, q.city);
    }
    slots(q) {
        return this.bookings.slots(q);
    }
};
exports.ServicesController = ServicesController;
__decorate([
    (0, common_1.Get)('categories'),
    (0, swagger_1.ApiOperation)({ summary: 'Kinds of home service in a city, with the lowest price' }),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(cityQuery))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ServicesController.prototype, "categories", null);
__decorate([
    (0, common_1.Get)('categories/:slug'),
    (0, swagger_1.ApiOperation)({ summary: 'One kind of service: price list, rating and reviews' }),
    __param(0, (0, common_1.Param)('slug')),
    __param(1, (0, common_1.Query)(new zod_pipe_1.ZodPipe(cityQuery))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], ServicesController.prototype, "category", null);
__decorate([
    (0, common_1.Get)('slots'),
    (0, decorators_1.RateLimit)({ limit: 120, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({ summary: 'Arrival times for the next 7 days, and which are free' }),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.slotQuerySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ServicesController.prototype, "slots", null);
exports.ServicesController = ServicesController = __decorate([
    (0, swagger_1.ApiTags)('services'),
    (0, decorators_1.Public)(),
    (0, decorators_1.RateLimit)({ limit: 3000, windowSec: 60 }) // the web server asks for many customers from one IP
    ,
    (0, common_1.Controller)('services'),
    __metadata("design:paramtypes", [service_catalog_service_1.ServiceCatalogService,
        bookings_service_1.BookingsService])
], ServicesController);
let BookingsController = class BookingsController {
    bookings;
    constructor(bookings) {
        this.bookings = bookings;
    }
    create(u, b) {
        return this.bookings.create(u.id, b);
    }
    list(u, q) {
        return this.bookings.list({ customerId: u.id }, q, 'customer');
    }
    get(u, id) {
        return this.bookings.get({ id, customerId: u.id }, 'customer');
    }
    cancel(u, id, b) {
        return this.bookings.cancel(u.id, id, b.reason);
    }
    reschedule(u, id, b) {
        return this.bookings.reschedule(u.id, id, b.slotStart);
    }
    review(u, id, b) {
        return this.bookings.review(u.id, id, b);
    }
};
exports.BookingsController = BookingsController;
__decorate([
    (0, common_1.Post)(),
    (0, decorators_1.RequirePermissions)('orders.create'),
    (0, decorators_1.RateLimit)({ limit: 30, windowSec: 60 }) // many phones share one mobile-network IP
    ,
    (0, swagger_1.ApiOperation)({ summary: 'Book a home service' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.bookingSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "create", null);
__decorate([
    (0, common_1.Get)(),
    (0, decorators_1.RequirePermissions)('orders.read.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.bookingListSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "list", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, decorators_1.RequirePermissions)('orders.read.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "get", null);
__decorate([
    (0, common_1.Post)(':id/cancel'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.read.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.orderCancelSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "cancel", null);
__decorate([
    (0, common_1.Post)(':id/reschedule'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.read.own'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.rescheduleSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "reschedule", null);
__decorate([
    (0, common_1.Post)(':id/review'),
    (0, decorators_1.RequirePermissions)('reviews.write'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.reviewSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], BookingsController.prototype, "review", null);
exports.BookingsController = BookingsController = __decorate([
    (0, swagger_1.ApiTags)('bookings'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('bookings'),
    __metadata("design:paramtypes", [bookings_service_1.BookingsService])
], BookingsController);
//# sourceMappingURL=services.controller.js.map