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
exports.SiteController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const maintenance_service_1 = require("../access/maintenance.service");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const modules_service_1 = require("./modules.service");
const pages_service_1 = require("./pages.service");
const site_service_1 = require("./site.service");
let SiteController = class SiteController {
    site;
    pages;
    modules;
    maintenance;
    constructor(site, pages, modules, maintenance) {
        this.site = site;
        this.pages = pages;
        this.modules = modules;
        this.maintenance = maintenance;
    }
    info() {
        return this.site.info();
    }
    contact() {
        return this.site.contact();
    }
    update(user, body) {
        return this.site.updateContact(user.id, body);
    }
    // ─── Legal & grievance ───
    legal() {
        return this.site.legal();
    }
    updateLegal(user, body) {
        return this.site.updateLegal(user.id, body);
    }
    // ─── Policy & About pages ───
    page(slug) {
        return this.pages.get(slug);
    }
    pageList() {
        return this.pages.list();
    }
    savePage(user, slug, body) {
        return this.pages.update(user.id, slug, body);
    }
    // ─── Maintenance ───
    getMaintenance() {
        return this.maintenance.get();
    }
    setMaintenance(user, body) {
        return this.maintenance.update(user.id, body);
    }
    // ─── Modules by city ───
    moduleFlags() {
        return this.modules.admin();
    }
    setModule(body) {
        return this.modules.setFlag(body);
    }
    setCity(id, body) {
        return this.modules.setCityActive(id, body.isActive);
    }
};
exports.SiteController = SiteController;
__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Get)('site'),
    (0, swagger_1.ApiOperation)({ summary: 'Public site info: name, logo, contact details and social links' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "info", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Get)('admin/settings/contact'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "contact", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Put)('admin/settings/contact'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Update phone, WhatsApp, email, address and social links' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.contactSettingsSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "update", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Get)('admin/settings/legal'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "legal", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Put)('admin/settings/legal'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Business details (legal name, GSTIN…) and grievance officer' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.legalSettingsSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "updateLegal", null);
__decorate([
    (0, decorators_1.Public)(),
    (0, common_1.Get)('pages/:slug'),
    (0, swagger_1.ApiOperation)({ summary: 'A policy/about page in Hindi and English' }),
    __param(0, (0, common_1.Param)('slug', new zod_pipe_1.ZodPipe(shared_1.pageSlugSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "page", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Get)('admin/pages'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "pageList", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Put)('admin/pages/:slug'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Save a page (Hindi + English)' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('slug', new zod_pipe_1.ZodPipe(shared_1.pageSlugSchema))),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.pageContentSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "savePage", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Get)('admin/settings/maintenance'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "getMaintenance", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Put)('admin/settings/maintenance'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Turn maintenance mode on/off with a Hindi + English message' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.maintenanceSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "setMaintenance", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Get)('admin/modules'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Cities, modules and their on/off switches' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "moduleFlags", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Put)('admin/modules'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Switch a module on/off for one city (or the all-cities default)' }),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.moduleFlagSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "setModule", null);
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Patch)('admin/cities/:id'),
    (0, decorators_1.RequirePermissions)('settings.manage'),
    (0, swagger_1.ApiOperation)({ summary: 'Make a city live or hide it' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.cityActiveSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], SiteController.prototype, "setCity", null);
exports.SiteController = SiteController = __decorate([
    (0, swagger_1.ApiTags)('site'),
    (0, common_1.Controller)(),
    __metadata("design:paramtypes", [site_service_1.SiteService,
        pages_service_1.PagesService,
        modules_service_1.ModulesService,
        maintenance_service_1.MaintenanceService])
], SiteController);
//# sourceMappingURL=site.controller.js.map