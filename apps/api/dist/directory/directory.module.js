"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.DirectoryModule = void 0;
const common_1 = require("@nestjs/common");
const owner_listings_controller_1 = require("./owner-listings.controller");
const owner_listings_service_1 = require("./owner-listings.service");
const directory_controller_1 = require("./directory.controller");
const directory_service_1 = require("./directory.service");
/** City directory: public search, free listings added by owners, and staff approval. */
let DirectoryModule = class DirectoryModule {
};
exports.DirectoryModule = DirectoryModule;
exports.DirectoryModule = DirectoryModule = __decorate([
    (0, common_1.Module)({
        controllers: [directory_controller_1.DirectoryController, owner_listings_controller_1.MyListingsController, owner_listings_controller_1.AdminDirectoryController],
        providers: [directory_service_1.DirectoryService, owner_listings_service_1.OwnerListingsService],
    })
], DirectoryModule);
//# sourceMappingURL=directory.module.js.map