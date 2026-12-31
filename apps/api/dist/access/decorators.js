"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CurrentUser = exports.RateLimit = exports.Roles = exports.RequirePermissions = exports.Public = exports.RATE_LIMIT = exports.REQUIRED_ROLES = exports.REQUIRED_PERMISSIONS = exports.IS_PUBLIC = void 0;
const common_1 = require("@nestjs/common");
exports.IS_PUBLIC = 'access:public';
exports.REQUIRED_PERMISSIONS = 'access:permissions';
exports.REQUIRED_ROLES = 'access:roles';
exports.RATE_LIMIT = 'access:rate_limit';
/** Every route needs a logged-in user unless marked @Public(). */
const Public = () => (0, common_1.SetMetadata)(exports.IS_PUBLIC, true);
exports.Public = Public;
/** User must have ALL of these permissions (from any of their roles). */
const RequirePermissions = (...permissions) => (0, common_1.SetMetadata)(exports.REQUIRED_PERMISSIONS, permissions);
exports.RequirePermissions = RequirePermissions;
/** User must have AT LEAST ONE of these roles. Prefer permissions; use roles for coarse areas. */
const Roles = (...roles) => (0, common_1.SetMetadata)(exports.REQUIRED_ROLES, roles);
exports.Roles = Roles;
/** Override the default per-IP/per-user limit for a route. `false` disables limiting (health checks). */
const RateLimit = (opts) => (0, common_1.SetMetadata)(exports.RATE_LIMIT, opts);
exports.RateLimit = RateLimit;
/** @CurrentUser() user: RequestUser — on any non-public route. */
exports.CurrentUser = (0, common_1.createParamDecorator)((_, ctx) => {
    const user = ctx.switchToHttp().getRequest().user;
    if (!user)
        throw new common_1.UnauthorizedException('Please log in');
    return user;
});
//# sourceMappingURL=decorators.js.map