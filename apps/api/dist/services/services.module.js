"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ServicesModule = void 0;
const common_1 = require("@nestjs/common");
const accounts_module_1 = require("../accounts/accounts.module");
const files_module_1 = require("../files/files.module");
const admin_services_controller_1 = require("./admin-services.controller");
const bookings_service_1 = require("./bookings.service");
const provider_controller_1 = require("./provider.controller");
const providers_service_1 = require("./providers.service");
const service_catalog_service_1 = require("./service-catalog.service");
const services_controller_1 = require("./services.controller");
/** Home services: what can be booked, bookings, workers and the staff controls for them. */
let ServicesModule = class ServicesModule {
};
exports.ServicesModule = ServicesModule;
exports.ServicesModule = ServicesModule = __decorate([
    (0, common_1.Module)({
        imports: [accounts_module_1.AccountsModule, files_module_1.FilesModule],
        controllers: [
            services_controller_1.ServicesController,
            services_controller_1.BookingsController,
            provider_controller_1.ProviderController,
            admin_services_controller_1.AdminServicesController,
        ],
        providers: [service_catalog_service_1.ServiceCatalogService, bookings_service_1.BookingsService, providers_service_1.ProvidersService],
    })
], ServicesModule);
//# sourceMappingURL=services.module.js.map