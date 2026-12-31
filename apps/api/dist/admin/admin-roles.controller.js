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
exports.AdminRolesController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const admin_ai_service_1 = require("./admin-ai.service");
const admin_roles_service_1 = require("./admin-roles.service");
let AdminRolesController = class AdminRolesController {
    roles;
    ai;
    constructor(roles, ai) {
        this.roles = roles;
        this.ai = ai;
    }
    permissions() {
        return this.roles.permissions();
    }
    list() {
        return this.roles.list();
    }
    create(u, body) {
        return this.roles.create(u.id, body);
    }
    update(u, key, body) {
        return this.roles.update(u.id, key, body);
    }
    remove(key) {
        return this.roles.remove(key);
    }
    aiList() {
        return this.ai.list();
    }
    aiUpdate(u, id, body) {
        return this.ai.update(u.id, id, body);
    }
    aiRemoveKey(u, id) {
        return this.ai.removeKey(u.id, id);
    }
};
exports.AdminRolesController = AdminRolesController;
__decorate([
    (0, common_1.Get)('permissions'),
    (0, decorators_1.RequirePermissions)('users.read.all'),
    (0, swagger_1.ApiOperation)({ summary: 'All permissions with descriptions' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminRolesController.prototype, "permissions", null);
__decorate([
    (0, common_1.Get)('roles'),
    (0, decorators_1.RequirePermissions)('users.read.all'),
    (0, swagger_1.ApiOperation)({ summary: 'Roles with their permissions and number of users' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminRolesController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('roles'),
    (0, decorators_1.RequirePermissions)('roles.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Create a custom role (only with permissions you hold)' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.roleCreateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AdminRolesController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)('roles/:key'),
    (0, decorators_1.RequirePermissions)('roles.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Rename a role or change its permissions (applies immediately)' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('key', new zod_pipe_1.ZodPipe(shared_1.roleKeySchema))),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.roleUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], AdminRolesController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)('roles/:key'),
    (0, common_1.HttpCode)(204),
    (0, decorators_1.RequirePermissions)('roles.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Delete a custom role that no user has' }),
    __param(0, (0, common_1.Param)('key', new zod_pipe_1.ZodPipe(shared_1.roleKeySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], AdminRolesController.prototype, "remove", null);
__decorate([
    (0, common_1.Get)('ai/providers'),
    (0, decorators_1.RequirePermissions)('ai.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'AI providers: key saved (last 4 only), on/off, model' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdminRolesController.prototype, "aiList", null);
__decorate([
    (0, common_1.Put)('ai/providers/:id'),
    (0, decorators_1.RequirePermissions)('ai.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Save an AI key (encrypted) and/or settings for a provider' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', new zod_pipe_1.ZodPipe(shared_1.aiProviderIdSchema))),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.aiProviderUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], AdminRolesController.prototype, "aiUpdate", null);
__decorate([
    (0, common_1.Delete)('ai/providers/:id/key'),
    (0, decorators_1.RequirePermissions)('ai.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Delete the saved key for a provider (turns it off)' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', new zod_pipe_1.ZodPipe(shared_1.aiProviderIdSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AdminRolesController.prototype, "aiRemoveKey", null);
exports.AdminRolesController = AdminRolesController = __decorate([
    (0, swagger_1.ApiTags)('admin'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('admin'),
    __metadata("design:paramtypes", [admin_roles_service_1.AdminRolesService,
        admin_ai_service_1.AdminAiService])
], AdminRolesController);
//# sourceMappingURL=admin-roles.controller.js.map