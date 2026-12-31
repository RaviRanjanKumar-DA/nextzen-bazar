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
exports.PaymentsController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const refunds_service_1 = require("../payments/refunds.service");
const checkout_payments_service_1 = require("./checkout-payments.service");
let PaymentsController = class PaymentsController {
    payments;
    refunds;
    constructor(payments, refunds) {
        this.payments = payments;
        this.refunds = refunds;
    }
    start(u, id) {
        return this.payments.start(u.id, id);
    }
    confirm(u, id, b) {
        return this.payments.confirm(u.id, id, b);
    }
    mock(u, id) {
        return this.payments.mockPay(u.id, id);
    }
    webhook(req, signature) {
        return this.payments.webhook(req.rawBody, signature ?? '');
    }
    setup() {
        return this.refunds.setup();
    }
    list(q) {
        return this.refunds.list(q);
    }
    retry(id) {
        return this.refunds.retry(id);
    }
    done(id, b) {
        return this.refunds.markDone(id, b.reference);
    }
};
exports.PaymentsController = PaymentsController;
__decorate([
    (0, common_1.Post)('orders/:id/pay'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Open the online payment for this order’s checkout' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], PaymentsController.prototype, "start", null);
__decorate([
    (0, common_1.Post)('orders/:id/pay/confirm'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.create'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.paymentConfirmSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], PaymentsController.prototype, "confirm", null);
__decorate([
    (0, common_1.Post)('orders/:id/pay/mock'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('orders.create'),
    (0, swagger_1.ApiOperation)({ summary: 'Pretend to pay (development only; 404 with a real payment company)' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], PaymentsController.prototype, "mock", null);
__decorate([
    (0, common_1.Post)('payments/webhook'),
    (0, decorators_1.Public)(),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RateLimit)({ limit: 600, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({ summary: 'Messages from Razorpay, checked by their signature' }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Headers)('x-razorpay-signature')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], PaymentsController.prototype, "webhook", null);
__decorate([
    (0, common_1.Get)('admin/payments/setup'),
    (0, decorators_1.RequirePermissions)('orders.read.all'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], PaymentsController.prototype, "setup", null);
__decorate([
    (0, common_1.Get)('admin/payments/refunds'),
    (0, decorators_1.RequirePermissions)('orders.read.all'),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.refundListSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], PaymentsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('admin/payments/refunds/:id/retry'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('payouts.manage'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], PaymentsController.prototype, "retry", null);
__decorate([
    (0, common_1.Post)('admin/payments/refunds/:id/done'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('payouts.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'A failed refund was paid back another way' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.refundDoneSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], PaymentsController.prototype, "done", null);
exports.PaymentsController = PaymentsController = __decorate([
    (0, swagger_1.ApiTags)('payments'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [checkout_payments_service_1.CheckoutPaymentsService,
        refunds_service_1.RefundsService])
], PaymentsController);
//# sourceMappingURL=payments.controller.js.map