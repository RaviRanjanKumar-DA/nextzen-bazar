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
Object.defineProperty(exports, "__esModule", { value: true });
exports.MaintenanceGuard = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const maintenance_service_1 = require("./maintenance.service");
/** Always reachable, so people can log in, read policies and staff can switch it off. */
const OPEN = ['/v1/auth', '/v1/site', '/v1/health', '/v1/pages', '/v1/admin', '/docs'];
/**
 * Runs after AccessGuard. During maintenance, non-staff requests get 503 with the
 * bilingual message in details, which the apps show as a full-screen notice.
 */
let MaintenanceGuard = class MaintenanceGuard {
    maintenance;
    constructor(maintenance) {
        this.maintenance = maintenance;
    }
    async canActivate(ctx) {
        const req = ctx.switchToHttp().getRequest();
        const path = req.path ?? req.url;
        if (OPEN.some((p) => path === p || path.startsWith(`${p}/`)))
            return true;
        const m = await this.maintenance.get();
        if (!m.enabled || (req.user && (0, shared_1.isStaff)(req.user.roles)))
            return true;
        throw new common_1.ServiceUnavailableException({
            message: m.message.en,
            details: { maintenance: true, message: m.message },
        });
    }
};
exports.MaintenanceGuard = MaintenanceGuard;
exports.MaintenanceGuard = MaintenanceGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [maintenance_service_1.MaintenanceService])
], MaintenanceGuard);
//# sourceMappingURL=maintenance.guard.js.map