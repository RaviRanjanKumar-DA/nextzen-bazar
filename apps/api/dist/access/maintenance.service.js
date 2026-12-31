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
exports.MaintenanceService = exports.MAINTENANCE_DEFAULT = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
const KEY = 'maintenance';
const CACHE = 'site:maintenance';
exports.MAINTENANCE_DEFAULT = {
    enabled: false,
    message: {
        hi: 'हम ऐप को बेहतर बना रहे हैं। कृपया थोड़ी देर बाद फिर आएँ।',
        en: 'We are improving the app. Please come back in a little while.',
    },
};
/** Maintenance switch: when on, customers see a friendly message; staff keep working. */
let MaintenanceService = class MaintenanceService {
    prisma;
    audit;
    redis;
    constructor(prisma, audit, redis) {
        this.prisma = prisma;
        this.audit = audit;
        this.redis = redis;
    }
    async get() {
        const cached = await this.redis.get(CACHE);
        if (cached)
            return JSON.parse(cached);
        const row = await this.prisma.appSetting.findUnique({ where: { key: KEY } });
        const parsed = shared_1.maintenanceSchema.safeParse(row?.value);
        const value = parsed.success
            ? {
                enabled: parsed.data.enabled,
                message: {
                    hi: parsed.data.message.hi || exports.MAINTENANCE_DEFAULT.message.hi,
                    en: parsed.data.message.en || exports.MAINTENANCE_DEFAULT.message.en,
                },
            }
            : exports.MAINTENANCE_DEFAULT;
        await this.redis.set(CACHE, JSON.stringify(value), 'EX', 30);
        return value;
    }
    async update(actorId, value) {
        const before = await this.get();
        await this.prisma.$transaction(async (tx) => {
            await tx.appSetting.upsert({
                where: { key: KEY },
                update: { value, updatedBy: actorId },
                create: { key: KEY, value, updatedBy: actorId },
            });
            await this.audit.record({
                action: value.enabled ? 'settings.maintenance.on' : 'settings.maintenance.off',
                entityType: 'setting',
                entityId: KEY,
                before,
                after: value,
            }, tx);
        });
        await this.redis.del(CACHE, 'site:info');
        return this.get();
    }
};
exports.MaintenanceService = MaintenanceService;
exports.MaintenanceService = MaintenanceService = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, common_1.Inject)(redis_module_1.REDIS)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService, Function])
], MaintenanceService);
//# sourceMappingURL=maintenance.service.js.map