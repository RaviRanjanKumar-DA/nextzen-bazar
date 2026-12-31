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
exports.FilesModule = exports.FilesController = exports.FilesService = exports.WORKER_PHOTO = exports.PRODUCT_IMAGE = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const decorators_1 = require("../access/decorators");
const env_1 = require("../config/env");
const prisma_service_1 = require("../prisma/prisma.service");
const image_type_1 = require("./image-type");
const storage_1 = require("./storage");
exports.PRODUCT_IMAGE = 'product_image';
exports.WORKER_PHOTO = 'worker_photo';
const FOLDER = { [exports.PRODUCT_IMAGE]: 'products', [exports.WORKER_PHOTO]: 'workers' };
let FilesService = class FilesService {
    prisma;
    storage;
    constructor(prisma, storage) {
        this.prisma = prisma;
        this.storage = storage;
    }
    async saveImage(ownerId, data, purpose = exports.PRODUCT_IMAGE) {
        const mimeType = Buffer.isBuffer(data) ? (0, image_type_1.sniffImage)(data) : null;
        if (!Buffer.isBuffer(data) || !mimeType)
            throw new common_1.BadRequestException('Upload a JPG, PNG or WebP photo');
        const key = `${FOLDER[purpose]}/${(0, node_crypto_1.randomUUID)()}.${mimeType.split('/')[1]}`;
        await this.storage.put(key, data, mimeType);
        return this.prisma.file.create({
            data: {
                ownerId,
                bucket: this.storage.bucket,
                key,
                visibility: 'public',
                mimeType,
                sizeBytes: data.length,
                sha256: (0, node_crypto_1.createHash)('sha256').update(data).digest('hex'),
                purpose,
            },
            select: { id: true },
        });
    }
    async readPublic(id) {
        const file = await this.prisma.file.findFirst({
            where: { id, visibility: 'public', deletedAt: null },
        });
        const data = file && (await this.storage.get(file.key));
        if (!data)
            throw new common_1.NotFoundException('File not found');
        return { data, mimeType: file.mimeType };
    }
};
exports.FilesService = FilesService;
exports.FilesService = FilesService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Inject)(storage_1.STORAGE)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, Object])
], FilesService);
let FilesController = class FilesController {
    files;
    constructor(files) {
        this.files = files;
    }
    upload(user, data) {
        return this.files.saveImage(user.id, data);
    }
    async read(id, res) {
        const { data, mimeType } = await this.files.readPublic(id);
        res.setHeader('Content-Type', mimeType);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.end(data);
    }
};
exports.FilesController = FilesController;
__decorate([
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Post)('images'),
    (0, decorators_1.RequirePermissions)('catalog.manage.own'),
    (0, decorators_1.RateLimit)({ limit: 60, windowSec: 60 }),
    (0, swagger_1.ApiConsumes)('image/jpeg', 'image/png', 'image/webp'),
    (0, swagger_1.ApiOperation)({ summary: 'Upload one product photo (raw bytes as the request body, max 4 MB)' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], FilesController.prototype, "upload", null);
__decorate([
    (0, decorators_1.Public)(),
    (0, decorators_1.RateLimit)(false) // a shop page shows dozens of photos; browsers and CDNs cache them for good
    ,
    (0, common_1.Get)(':id'),
    (0, swagger_1.ApiOperation)({ summary: 'A public file (product photo)' }),
    __param(0, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(1, (0, common_1.Res)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], FilesController.prototype, "read", null);
exports.FilesController = FilesController = __decorate([
    (0, swagger_1.ApiTags)('files'),
    (0, common_1.Controller)('files'),
    __metadata("design:paramtypes", [FilesService])
], FilesController);
let FilesModule = class FilesModule {
};
exports.FilesModule = FilesModule;
exports.FilesModule = FilesModule = __decorate([
    (0, common_1.Module)({
        controllers: [FilesController],
        providers: [
            FilesService,
            { provide: storage_1.STORAGE, inject: [env_1.ENV], useFactory: (env) => (0, storage_1.createStorage)(env) },
        ],
        exports: [FilesService],
    })
], FilesModule);
//# sourceMappingURL=files.module.js.map