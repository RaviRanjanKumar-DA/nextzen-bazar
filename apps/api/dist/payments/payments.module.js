"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PaymentsModule = void 0;
const common_1 = require("@nestjs/common");
const env_1 = require("../config/env");
const provider_1 = require("./provider");
const refunds_service_1 = require("./refunds.service");
/** The payment company (Razorpay, or a pretend one) and refunds through it. */
let PaymentsModule = class PaymentsModule {
};
exports.PaymentsModule = PaymentsModule;
exports.PaymentsModule = PaymentsModule = __decorate([
    (0, common_1.Module)({
        providers: [
            { provide: provider_1.PAYMENT_PROVIDER, useFactory: (env) => (0, provider_1.makeProvider)(env), inject: [env_1.ENV] },
            refunds_service_1.RefundsService,
        ],
        exports: [provider_1.PAYMENT_PROVIDER, refunds_service_1.RefundsService],
    })
], PaymentsModule);
//# sourceMappingURL=payments.module.js.map