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
exports.DirectoryController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const directory_service_1 = require("./directory.service");
/** Open to everyone. The website calls it from one server address, so the limit is higher. */
let DirectoryController = class DirectoryController {
    directory;
    constructor(directory) {
        this.directory = directory;
    }
    cities() {
        return this.directory.cities();
    }
    summary(city) {
        return this.directory.summary(city);
    }
    search(city, query) {
        return this.directory.search(city, query);
    }
    detail(city, id) {
        return this.directory.detail(city, id);
    }
};
exports.DirectoryController = DirectoryController;
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({ summary: 'Cities that have a directory, with the number of listings' }),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], DirectoryController.prototype, "cities", null);
__decorate([
    (0, common_1.Get)(':city'),
    (0, swagger_1.ApiOperation)({ summary: 'Categories and areas of a city, with counts' }),
    __param(0, (0, common_1.Param)('city')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], DirectoryController.prototype, "summary", null);
__decorate([
    (0, common_1.Get)(':city/listings'),
    (0, swagger_1.ApiOperation)({ summary: 'Search shops and services: q, category, area, near=lat,lng, page' }),
    __param(0, (0, common_1.Param)('city')),
    __param(1, (0, common_1.Query)(new zod_pipe_1.ZodPipe(shared_1.directoryQuerySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], DirectoryController.prototype, "search", null);
__decorate([
    (0, common_1.Get)(':city/listings/:id'),
    (0, swagger_1.ApiOperation)({ summary: 'One listing with its source' }),
    __param(0, (0, common_1.Param)('city')),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String]),
    __metadata("design:returntype", void 0)
], DirectoryController.prototype, "detail", null);
exports.DirectoryController = DirectoryController = __decorate([
    (0, swagger_1.ApiTags)('directory'),
    (0, decorators_1.Public)(),
    (0, decorators_1.RateLimit)({ limit: 600, windowSec: 60 }),
    (0, common_1.Controller)('directory'),
    __metadata("design:paramtypes", [directory_service_1.DirectoryService])
], DirectoryController);
//# sourceMappingURL=directory.controller.js.map