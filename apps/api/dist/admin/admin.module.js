"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AdminModule = void 0;
const common_1 = require("@nestjs/common");
const auth_module_1 = require("../auth/auth.module");
const admin_ai_service_1 = require("./admin-ai.service");
const admin_dashboard_service_1 = require("./admin-dashboard.service");
const admin_roles_controller_1 = require("./admin-roles.controller");
const admin_roles_service_1 = require("./admin-roles.service");
const admin_users_controller_1 = require("./admin-users.controller");
const admin_users_service_1 = require("./admin-users.service");
/** Admin APIs: users, roles & permissions, AI provider keys, audit log. */
let AdminModule = class AdminModule {
};
exports.AdminModule = AdminModule;
exports.AdminModule = AdminModule = __decorate([
    (0, common_1.Module)({
        imports: [auth_module_1.AuthModule],
        controllers: [admin_users_controller_1.AdminUsersController, admin_roles_controller_1.AdminRolesController],
        providers: [admin_users_service_1.AdminUsersService, admin_roles_service_1.AdminRolesService, admin_ai_service_1.AdminAiService, admin_dashboard_service_1.AdminDashboardService],
        exports: [admin_ai_service_1.AdminAiService],
    })
], AdminModule);
//# sourceMappingURL=admin.module.js.map