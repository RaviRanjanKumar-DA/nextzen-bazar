"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthModule = void 0;
const common_1 = require("@nestjs/common");
const auth_controller_1 = require("./auth.controller");
const auth_service_1 = require("./auth.service");
const google_verifier_1 = require("./google.verifier");
const otp_service_1 = require("./otp.service");
const two_factor_service_1 = require("./two-factor.service");
const sms_sender_1 = require("./sms.sender");
const env_1 = require("../config/env");
let AuthModule = class AuthModule {
};
exports.AuthModule = AuthModule;
exports.AuthModule = AuthModule = __decorate([
    (0, common_1.Module)({
        controllers: [auth_controller_1.AuthController],
        providers: [
            auth_service_1.AuthService,
            otp_service_1.OtpService,
            google_verifier_1.GoogleVerifier,
            two_factor_service_1.TwoFactorService,
            { provide: sms_sender_1.SMS_SENDER, inject: [env_1.ENV], useFactory: sms_sender_1.makeSmsSender },
        ],
        exports: [two_factor_service_1.TwoFactorService, otp_service_1.OtpService],
    })
], AuthModule);
//# sourceMappingURL=auth.module.js.map