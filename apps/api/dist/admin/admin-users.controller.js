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
exports.AdminUsersController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const zod_1 = require("zod");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const admin_dashboard_service_1 = require("./admin-dashboard.service");
const admin_users_service_1 = require("./admin-users.service");
const page = {
    page: zod_1.z.coerce.number().int().min(1).default(1),
    pageSize: zod_1.z.coerce.number().int().min(1).max(100).default(20),
};
const userListQuery = zod_1.z.object({
    q: zod_1.z.string().max(100).optional(),
    role: zod_1.z.string().max(40).optional(),
    status: zod_1.z.enum(['active', 'blocked', 'deleted']).optional(),
    ...page,
});
const auditQuery = zod_1.z.object({
    entityType: zod_1.z.string().max(40).optional(),
    entityId: zod_1.z.string().max(64).optional(),
    actorId: zod_1.z.string().uuid().optional(),
    action: zod_1.z.string().max(80).optional(),
    ...page,
});
const roleBody = zod_1.z.object({ role: zod_1.z.string().min(2).max(40) });
const blockBody = zod_1.z.object({ reason: zod_1.z.string().trim().min(3).max(255) });
let AdminUsersController = class AdminUsersController {
    users;
    dashboard;
    constructor(users, dashboard) {
        this.users = users;
        this.dashboard = dashboard;
    }
    stats() {
        return this.dashboard.stats();
    }
    list(q) {
        return this.users.list(q);
    }
    invite(me, b) {
        return this.users.invite(me.id, b);
    }
    resetTwoFactor(me, id) {
        return this.users.resetTwoFactor(me.id, id);
    }
    get(id) {
        return this.users.get(id);
    }
    grant(me, id, b) {
        return this.users.grantRole(me.id, id, b.role);
    }
    revoke(me, id, role) {
        return this.users.revokeRole(me.id, id, role);
    }
    block(me, id, b) {
        return this.users.block(me.id, id, b.reason);
    }
    unblock(id) {
        return this.users.unblock(id);
    }
    auditLogs(q) {
        return this.users.auditLogs(q);
    }
};
exports.AdminUsersController = AdminUsersController;
__decorate([
    (0, common_1.Get)('dashboard'),
    (0, decorators_1.RequirePermissions)('users.read.all'),
    (0, swagger_1.ApiOperation)({ summary: "Today's numbers (IST), staff without 2-step, maintenance state" }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminUsersController.prototype, "stats", null);
__decorate([
    (0, common_1.Get)('users'),
    (0, decorators_1.RequirePermissions)('users.read.all'),
    (0, swagger_1.ApiOperation)({ summary: 'Search users (phone, email, name), filter by role/status' }),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(userListQuery))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [void 0]),
    __metadata("design:returntype", void 0)
], AdminUsersController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('users'),
    (0, decorators_1.RequirePermissions)('users.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Add a staff member by phone (before their first login)' }),
    (0, swagger_1.ApiBody)({ schema: { example: { phone: '9876543210', name: 'Amit', roles: ['executive'] } } }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.staffInviteSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AdminUsersController.prototype, "invite", null);
__decorate([
    (0, common_1.Post)('users/:id/2fa/reset'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('users.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Turn off 2-step for a staff member who lost their phone' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AdminUsersController.prototype, "resetTwoFactor", null);
__decorate([
    (0, common_1.Get)('users/:id'),
    (0, decorators_1.RequirePermissions)('users.read.all'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminUsersController.prototype, "get", null);
__decorate([
    (0, common_1.Post)('users/:id/roles'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('users.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Give a user a role (takes effect immediately)' }),
    (0, swagger_1.ApiBody)({ schema: { example: { role: 'vendor' } } }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(roleBody))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], AdminUsersController.prototype, "grant", null);
__decorate([
    (0, common_1.Delete)('users/:id/roles/:role'),
    (0, decorators_1.RequirePermissions)('users.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Remove a role from a user' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Param)('role')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], AdminUsersController.prototype, "revoke", null);
__decorate([
    (0, common_1.Post)('users/:id/block'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('users.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Block a user and end all their sessions' }),
    (0, swagger_1.ApiBody)({ schema: { example: { reason: 'Fraudulent orders' } } }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(blockBody))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], AdminUsersController.prototype, "block", null);
__decorate([
    (0, common_1.Post)('users/:id/unblock'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.RequirePermissions)('users.manage'),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminUsersController.prototype, "unblock", null);
__decorate([
    (0, common_1.Get)('audit-logs'),
    (0, decorators_1.RequirePermissions)('audit.read'),
    (0, swagger_1.ApiOperation)({
        summary: 'Audit trail: who did what, when (filter by entity, actor, action prefix)',
    }),
    __param(0, (0, common_1.Query)(new zod_pipe_1.ZodPipe(auditQuery))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [void 0]),
    __metadata("design:returntype", void 0)
], AdminUsersController.prototype, "auditLogs", null);
exports.AdminUsersController = AdminUsersController = __decorate([
    (0, swagger_1.ApiTags)('admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('admin'),
    __metadata("design:paramtypes", [admin_users_service_1.AdminUsersService,
        admin_dashboard_service_1.AdminDashboardService])
], AdminUsersController);
//# sourceMappingURL=admin-users.controller.js.map