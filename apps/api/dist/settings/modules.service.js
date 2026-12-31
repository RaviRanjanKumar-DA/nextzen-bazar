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
exports.ModulesService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const common_2 = require("@nestjs/common");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
const isModule = (m) => shared_1.MODULES.includes(m);
/**
 * Which modules are on in which city. A city's own switch wins; otherwise the
 * "all cities" default (cityId = null) applies; otherwise off.
 */
let ModulesService = class ModulesService {
    prisma;
    audit;
    redis;
    constructor(prisma, audit, redis) {
        this.prisma = prisma;
        this.audit = audit;
        this.redis = redis;
    }
    async admin() {
        const [cities, flags] = await Promise.all([
            this.prisma.city.findMany({
                orderBy: [{ isActive: 'desc' }, { nameEn: 'asc' }],
                select: { id: true, slug: true, nameEn: true, nameHi: true, state: true, isActive: true },
            }),
            this.prisma.featureFlag.findMany({ select: { module: true, cityId: true, enabled: true } }),
        ]);
        return {
            modules: [...shared_1.MODULES],
            cities,
            flags: flags.filter((f) => isModule(f.module)),
        };
    }
    /** Live cities with their switched-on modules (public, in /site). */
    async cityModules() {
        const [cities, flags] = await Promise.all([
            this.prisma.city.findMany({ where: { isActive: true }, orderBy: { nameEn: 'asc' } }),
            this.prisma.featureFlag.findMany(),
        ]);
        const global = new Map(flags.filter((f) => !f.cityId).map((f) => [f.module, f.enabled]));
        return cities.map((c) => {
            const own = new Map(flags.filter((f) => f.cityId === c.id).map((f) => [f.module, f.enabled]));
            return {
                slug: c.slug,
                nameEn: c.nameEn,
                nameHi: c.nameHi,
                modules: shared_1.MODULES.filter((m) => own.get(m) ?? global.get(m) ?? false),
            };
        });
    }
    async setFlag(b) {
        if (b.cityId && !(await this.prisma.city.findUnique({ where: { id: b.cityId } })))
            throw new common_1.BadRequestException('Unknown city');
        // (module, null) can't use the compound unique in Postgres, so find first.
        const existing = await this.prisma.featureFlag.findFirst({
            where: { module: b.module, cityId: b.cityId },
        });
        if (existing?.enabled === b.enabled)
            return this.admin();
        await this.prisma.$transaction(async (tx) => {
            if (existing)
                await tx.featureFlag.update({ where: { id: existing.id }, data: { enabled: b.enabled } });
            else
                await tx.featureFlag.create({ data: b });
            await this.audit.record({
                action: 'settings.module.update',
                entityType: 'feature_flag',
                entityId: `${b.module}:${b.cityId ?? 'all'}`,
                before: { enabled: existing?.enabled ?? null },
                after: { enabled: b.enabled },
            }, tx);
        });
        await this.redis.del('site:info');
        return this.admin();
    }
    async setCityActive(id, isActive) {
        const city = await this.prisma.city.findUnique({ where: { id } });
        if (!city)
            throw new common_1.NotFoundException('City not found');
        if (city.isActive !== isActive) {
            await this.prisma.$transaction(async (tx) => {
                await tx.city.update({ where: { id }, data: { isActive } });
                await this.audit.record({
                    action: isActive ? 'city.activate' : 'city.deactivate',
                    entityType: 'city',
                    entityId: id,
                    before: { isActive: city.isActive },
                    after: { isActive },
                }, tx);
            });
            await this.redis.del('site:info');
        }
        return this.admin();
    }
};
exports.ModulesService = ModulesService;
exports.ModulesService = ModulesService = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, common_2.Inject)(redis_module_1.REDIS)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService, Function])
], ModulesService);
//# sourceMappingURL=modules.service.js.map