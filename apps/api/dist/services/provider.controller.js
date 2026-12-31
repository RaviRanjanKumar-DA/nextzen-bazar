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
exports.ProviderController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const zod_1 = require("zod");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const ledger_service_1 = require("../accounts/ledger.service");
const bookings_service_1 = require("./bookings.service");
const providers_service_1 = require("./providers.service");
const onlineBody = zod_1.z.object({ isOnline: zod_1.z.boolean() }).strict();
/** The worker's side. Every query is limited to the caller's own jobs. */
let ProviderController = class ProviderController {
    providers;
    bookings;
    ledger;
    constructor(providers, bookings, ledger) {
        this.providers = providers;
        this.bookings = bookings;
        this.ledger = ledger;
    }
    mine(u) {
        return this.providers.mine(u.id);
    }
    apply(u, b) {
        return this.providers.apply(u.id, b);
    }
    photo(u, data) {
        return this.providers.setPhoto(u.id, data);
    }
    setOnline(u, b) {
        return this.providers.setOnline(u.id, b.isOnline);
    }
    async stats(u) {
        return this.providers.stats(await this.providers.require(u.id));
    }
    async newJobs(u) {
        return this.bookings.openJobs(await this.providers.require(u.id));
    }
    async jobs(u, q) {
        const { id: providerId } = await this.providers.require(u.id);
        return this.bookings.list({ providerId }, q, 'provider');
    }
    async accept(u, id) {
        return this.bookings.accept(await this.providers.require(u.id), id);
    }
    async move(u, id, b) {
        return this.bookings.providerUpdate(await this.providers.require(u.id), id, b);
    }
    async extra(u, id, b) {
        return this.bookings.setExtra(await this.providers.require(u.id), id, b);
    }
    async account(u, q) {
        return this.ledger.account('provider', (await this.providers.require(u.id)).id, q.page);
    }
    async setUpi(u, b) {
        return this.ledger.setUpi('provider', (await this.providers.require(u.id)).id, b.upiId);
    }
};
exports.ProviderController = ProviderController;
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({ summary: 'My worker profile or application (provider: null if none)' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ProviderController.prototype, "mine", null);
__decorate([
    (0, common_1.Put)(),
    (0, decorators_1.RequirePermissions)('profile.manage.own'),
    (0, swagger_1.ApiOperation)({ summary: 'Apply to work, or update my details' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.providerProfileSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ProviderController.prototype, "apply", null);
__decorate([
    (0, common_1.Post)('photo'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('profile.manage.own'),
    (0, decorators_1.RateLimit)({ limit: 10, windowSec: 60 }),
    (0, swagger_1.ApiConsumes)('image/jpeg', 'image/png', 'image/webp'),
    (0, swagger_1.ApiOperation)({ summary: 'My face photo (raw bytes). Customers see it after our check.' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ProviderController.prototype, "photo", null);
__decorate([
    (0, common_1.Put)('online'),
    (0, decorators_1.RequirePermissions)('schedule.manage.own'),
    (0, swagger_1.ApiOperation)({ summary: 'Start or stop taking new jobs' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(onlineBody))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ProviderController.prototype, "setOnline", null);
__decorate([
    (0, common_1.Get)('stats'),
    (0, decorators_1.RequirePermissions)('bookings.read.assigned'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ProviderController.prototype, "stats", null);
__decorate([
    (0, common_1.Get)('jobs/new'),
    (0, decorators_1.RequirePermissions)('bookings.read.assigned'),
    (0, swagger_1.ApiOperation)({ summary: 'Jobs nobody has taken yet that I could do' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], ProviderController.prototype, "newJobs", null);
__decorate([
    (0, common_1.Get)('jobs'),
    (0, decorators_1.RequirePermissions)('bookings.read.assigned'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.bookingListSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ProviderController.prototype, "jobs", null);
__decorate([
    (0, common_1.Post)('jobs/:id/accept'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('bookings.update.assigned'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], ProviderController.prototype, "accept", null);
__decorate([
    (0, common_1.Post)('jobs/:id/status'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('bookings.update.assigned'),
    (0, swagger_1.ApiOperation)({ summary: 'Set off, start, finish (with the customer’s code) or give it back' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.providerJobUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], ProviderController.prototype, "move", null);
__decorate([
    (0, common_1.Put)('jobs/:id/extra'),
    (0, decorators_1.RequirePermissions)('bookings.update.assigned'),
    (0, swagger_1.ApiOperation)({ summary: 'Extra charge for parts or more work; the customer gets a new code' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.extraChargeSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", Promise)
], ProviderController.prototype, "extra", null);
__decorate([
    (0, common_1.Get)('account'),
    (0, decorators_1.RequirePermissions)('payouts.read.own'),
    (0, swagger_1.ApiOperation)({ summary: 'What I owe, what I am owed, and every line of it' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.accountPageSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ProviderController.prototype, "account", null);
__decorate([
    (0, common_1.Put)('account/upi'),
    (0, decorators_1.RequirePermissions)('payouts.read.own'),
    (0, swagger_1.ApiOperation)({ summary: 'UPI ID my money is sent to' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.partnerUpiSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], ProviderController.prototype, "setUpi", null);
exports.ProviderController = ProviderController = __decorate([
    (0, swagger_1.ApiTags)('provider'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('provider'),
    __metadata("design:paramtypes", [providers_service_1.ProvidersService,
        bookings_service_1.BookingsService,
        ledger_service_1.LedgerService])
], ProviderController);
//# sourceMappingURL=provider.controller.js.map