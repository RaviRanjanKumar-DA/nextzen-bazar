"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AccessModule = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const audit_service_1 = require("../audit/audit.service");
const token_service_1 = require("../auth/token.service");
const access_guard_1 = require("./access.guard");
const access_service_1 = require("./access.service");
const maintenance_guard_1 = require("./maintenance.guard");
const maintenance_service_1 = require("./maintenance.service");
const rate_limit_guard_1 = require("./rate-limit.guard");
/** Global security layer. Guard order: rate limit → authentication + permissions → maintenance. */
let AccessModule = class AccessModule {
};
exports.AccessModule = AccessModule;
exports.AccessModule = AccessModule = __decorate([
    (0, common_1.Global)(),
    (0, common_1.Module)({
        providers: [
            token_service_1.TokenService,
            access_service_1.AccessService,
            audit_service_1.AuditService,
            maintenance_service_1.MaintenanceService,
            { provide: core_1.APP_GUARD, useClass: rate_limit_guard_1.RateLimitGuard },
            { provide: core_1.APP_GUARD, useClass: access_guard_1.AccessGuard },
            { provide: core_1.APP_GUARD, useClass: maintenance_guard_1.MaintenanceGuard },
        ],
        exports: [token_service_1.TokenService, access_service_1.AccessService, audit_service_1.AuditService, maintenance_service_1.MaintenanceService],
    })
], AccessModule);
//# sourceMappingURL=access.module.js.map