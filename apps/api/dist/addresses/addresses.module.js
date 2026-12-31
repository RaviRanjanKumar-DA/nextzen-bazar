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
exports.AddressesModule = exports.AddressesController = exports.AddressesService = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const decorators_1 = require("../access/decorators");
const zod_pipe_1 = require("../common/zod.pipe");
const prisma_service_1 = require("../prisma/prisma.service");
const MAX_ADDRESSES = 20;
const include = { city: { select: { slug: true } } };
const view = (a) => ({
    id: a.id,
    type: a.type,
    name: a.name,
    phone: a.phone,
    line1: a.line1,
    line2: a.line2,
    landmark: a.landmark,
    city: a.city?.slug ?? null,
    cityName: a.cityName,
    state: a.state,
    pincode: a.pincode,
    isDefault: a.isDefault,
});
/** A customer's saved addresses. Exactly one is the default while any exist. */
let AddressesService = class AddressesService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async list(userId) {
        const rows = await this.prisma.address.findMany({
            where: { userId, deletedAt: null },
            include,
            orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        });
        return rows.map(view);
    }
    async save(userId, b, id) {
        const city = await this.prisma.city.findFirst({ where: { slug: b.city, isActive: true } });
        if (!city)
            throw new common_1.BadRequestException('We do not deliver to this city yet');
        return this.prisma.$transaction(async (tx) => {
            const others = await tx.address.findMany({
                where: { userId, deletedAt: null, ...(id ? { id: { not: id } } : {}) },
                select: { id: true, isDefault: true },
            });
            if (id && !(await tx.address.findFirst({ where: { id, userId, deletedAt: null } })))
                throw new common_1.NotFoundException('Address not found');
            if (!id && others.length >= MAX_ADDRESSES)
                throw new common_1.BadRequestException('You have too many addresses. Delete one first.');
            const isDefault = b.isDefault || !others.some((o) => o.isDefault);
            if (isDefault)
                await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
            const data = {
                type: b.type,
                name: b.name,
                phone: b.phone,
                line1: b.line1,
                line2: b.line2 ?? null,
                landmark: b.landmark ?? null,
                cityId: city.id,
                cityName: city.nameEn,
                state: city.state,
                pincode: b.pincode,
                isDefault,
            };
            return view(id
                ? await tx.address.update({ where: { id }, data, include })
                : await tx.address.create({ data: { ...data, userId }, include }));
        });
    }
    async remove(userId, id) {
        await this.prisma.$transaction(async (tx) => {
            const a = await tx.address.findFirst({ where: { id, userId, deletedAt: null } });
            if (!a)
                throw new common_1.NotFoundException('Address not found');
            await tx.address.update({
                where: { id },
                data: { deletedAt: new Date(), isDefault: false },
            });
            if (!a.isDefault)
                return;
            const next = await tx.address.findFirst({
                where: { userId, deletedAt: null },
                orderBy: { createdAt: 'desc' },
            });
            if (next)
                await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
        });
        return { ok: true };
    }
};
exports.AddressesService = AddressesService;
exports.AddressesService = AddressesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], AddressesService);
let AddressesController = class AddressesController {
    addresses;
    constructor(addresses) {
        this.addresses = addresses;
    }
    list(u) {
        return this.addresses.list(u.id);
    }
    create(u, b) {
        return this.addresses.save(u.id, b);
    }
    update(u, id, b) {
        return this.addresses.save(u.id, b, id);
    }
    remove(u, id) {
        return this.addresses.remove(u.id, id);
    }
};
exports.AddressesController = AddressesController;
__decorate([
    (0, common_1.Get)(),
    (0, swagger_1.ApiOperation)({ summary: 'My saved addresses, default first' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AddressesController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.addressSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AddressesController.prototype, "create", null);
__decorate([
    (0, common_1.Put)(':id'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __param(2, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.addressSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], AddressesController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AddressesController.prototype, "remove", null);
exports.AddressesController = AddressesController = __decorate([
    (0, swagger_1.ApiTags)('addresses'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, decorators_1.RequirePermissions)('profile.manage.own'),
    (0, common_1.Controller)('addresses'),
    __metadata("design:paramtypes", [AddressesService])
], AddressesController);
let AddressesModule = class AddressesModule {
};
exports.AddressesModule = AddressesModule;
exports.AddressesModule = AddressesModule = __decorate([
    (0, common_1.Module)({ controllers: [AddressesController], providers: [AddressesService] })
], AddressesModule);
//# sourceMappingURL=addresses.module.js.map