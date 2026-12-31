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
exports.AccessGuard = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const token_service_1 = require("../auth/token.service");
const access_service_1 = require("./access.service");
const decorators_1 = require("./decorators");
const request_context_1 = require("./request-context");
/**
 * Global guard (secure by default):
 *  1. @Public() routes pass.
 *  2. Otherwise a valid Bearer access token is required.
 *  3. Current status/roles/permissions come from AccessService (not the token), so blocks and
 *     role changes apply immediately.
 *  4. @RequirePermissions / @Roles are enforced.
 */
let AccessGuard = class AccessGuard {
    reflector;
    tokens;
    access;
    constructor(reflector, tokens, access) {
        this.reflector = reflector;
        this.tokens = tokens;
        this.access = access;
    }
    async canActivate(ctx) {
        const targets = [ctx.getHandler(), ctx.getClass()];
        if (this.reflector.getAllAndOverride(decorators_1.IS_PUBLIC, targets))
            return true;
        const req = ctx.switchToHttp().getRequest();
        const [scheme, token] = (req.headers.authorization ?? '').split(' ');
        if (scheme !== 'Bearer' || !token)
            throw new common_1.UnauthorizedException('Please log in');
        const payload = this.tokens.verifyAccess(token);
        if (payload.sid && (await this.tokens.isRevoked(payload.sid)))
            throw new common_1.UnauthorizedException('Session expired. Please log in again.');
        const access = await this.access.get(payload.sub);
        if (!access)
            throw new common_1.UnauthorizedException('Session expired. Please log in again.');
        if (access.status !== 'active')
            throw new common_1.ForbiddenException('This account is blocked. Please contact support.');
        req.user = {
            id: payload.sub,
            roles: access.roles,
            permissions: access.permissions,
            sessionId: payload.sid,
        };
        const store = (0, request_context_1.currentContext)();
        if (store)
            store.userId = payload.sub;
        const roles = this.reflector.getAllAndOverride(decorators_1.REQUIRED_ROLES, targets);
        if (roles?.length && !roles.some((r) => access.roles.includes(r))) {
            throw new common_1.ForbiddenException('You do not have permission to do this');
        }
        const perms = this.reflector.getAllAndMerge(decorators_1.REQUIRED_PERMISSIONS, targets);
        if (perms?.length && !perms.every((p) => access.permissions.includes(p))) {
            throw new common_1.ForbiddenException('You do not have permission to do this');
        }
        return true;
    }
};
exports.AccessGuard = AccessGuard;
exports.AccessGuard = AccessGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector,
        token_service_1.TokenService,
        access_service_1.AccessService])
], AccessGuard);
//# sourceMappingURL=access.guard.js.map