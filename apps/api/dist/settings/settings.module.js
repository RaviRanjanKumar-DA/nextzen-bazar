"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.SettingsModule = void 0;
const common_1 = require("@nestjs/common");
const auth_module_1 = require("../auth/auth.module");
const modules_service_1 = require("./modules.service");
const pages_service_1 = require("./pages.service");
const site_controller_1 = require("./site.controller");
const site_service_1 = require("./site.service");
/** Public site info + admin settings: contact, pages, maintenance, modules by city. */
let SettingsModule = class SettingsModule {
};
exports.SettingsModule = SettingsModule;
exports.SettingsModule = SettingsModule = __decorate([
    (0, common_1.Module)({
        imports: [auth_module_1.AuthModule],
        controllers: [site_controller_1.SiteController],
        providers: [site_service_1.SiteService, pages_service_1.PagesService, modules_service_1.ModulesService],
        exports: [site_service_1.SiteService, modules_service_1.ModulesService],
    })
], SettingsModule);
//# sourceMappingURL=settings.module.js.map