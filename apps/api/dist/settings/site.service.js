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
exports.SiteService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const maintenance_service_1 = require("../access/maintenance.service");
const audit_service_1 = require("../audit/audit.service");
const env_1 = require("../config/env");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
const otp_service_1 = require("../auth/otp.service");
const modules_service_1 = require("./modules.service");
const KEY = 'site.contact';
const CACHE = 'site:info';
const LEGAL_KEY = 'site.legal';
const DEFAULTS = {
    phone: `+91${shared_1.SUPPORT_PHONE}`,
    whatsapp: `+91${shared_1.SUPPORT_PHONE}`,
};
/** Unset fields are left out (so defaults apply and the public payload stays small). */
const dropEmpty = (v) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x !== undefined && !(Array.isArray(x) && !x.length)));
/** Business contact details and social links (public), editable by admins. */
let SiteService = class SiteService {
    prisma;
    audit;
    redis;
    maintenance;
    modules;
    otp;
    constructor(prisma, audit, redis, maintenance, modules, otp) {
        this.prisma = prisma;
        this.audit = audit;
        this.redis = redis;
        this.maintenance = maintenance;
        this.modules = modules;
        this.otp = otp;
    }
    async contact() {
        const row = await this.prisma.appSetting.findUnique({ where: { key: KEY } });
        const parsed = shared_1.contactSettingsSchema.safeParse(row?.value ?? {});
        return { ...DEFAULTS, ...(parsed.success ? dropEmpty(parsed.data) : {}) };
    }
    async info() {
        const cached = await this.redis.get(CACHE);
        if (cached)
            return JSON.parse(cached);
        const info = {
            name: shared_1.APP_NAME,
            logoUrl: `${(0, env_1.loadEnv)().WEB_URL}/brand/logo.png`,
            contact: await this.contact(),
            maintenance: await this.maintenance.get(),
            legal: await this.legal(),
            cities: await this.modules.cityModules(),
            loginBy: await this.otp.via(),
        };
        // Short cache: maintenance/module changes also clear it straight away.
        await this.redis.set(CACHE, JSON.stringify(info), 'EX', 60);
        return info;
    }
    async updateContact(actorId, value) {
        const before = await this.contact();
        const clean = dropEmpty(value);
        await this.prisma.$transaction(async (tx) => {
            await tx.appSetting.upsert({
                where: { key: KEY },
                update: { value: clean, updatedBy: actorId },
                create: { key: KEY, value: clean, updatedBy: actorId },
            });
            await this.audit.record({
                action: 'settings.contact.update',
                entityType: 'setting',
                entityId: KEY,
                before,
                after: clean,
            }, tx);
        });
        await this.redis.del(CACHE);
        return this.contact();
    }
    /** Seller details + grievance officer. Blank fields fall back to the defaults. */
    async legal() {
        const row = await this.prisma.appSetting.findUnique({ where: { key: LEGAL_KEY } });
        const parsed = shared_1.legalSettingsSchema.safeParse(row?.value ?? {});
        const v = parsed.success ? parsed.data : shared_1.legalSettingsSchema.parse({});
        const pick = (val, def) => Object.fromEntries(Object.entries(def).map(([k, d]) => [k, val[k] || d]));
        return { ...pick(v, shared_1.LEGAL_DEFAULTS), grievance: pick(v.grievance, shared_1.LEGAL_DEFAULTS.grievance) };
    }
    async updateLegal(actorId, value) {
        const before = await this.legal();
        await this.prisma.$transaction(async (tx) => {
            await tx.appSetting.upsert({
                where: { key: LEGAL_KEY },
                update: { value, updatedBy: actorId },
                create: { key: LEGAL_KEY, value, updatedBy: actorId },
            });
            await this.audit.record({
                action: 'settings.legal.update',
                entityType: 'setting',
                entityId: LEGAL_KEY,
                before,
                after: value,
            }, tx);
        });
        await this.redis.del(CACHE);
        return this.legal();
    }
};
exports.SiteService = SiteService;
exports.SiteService = SiteService = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, common_1.Inject)(redis_module_1.REDIS)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService, Function, maintenance_service_1.MaintenanceService,
        modules_service_1.ModulesService,
        otp_service_1.OtpService])
], SiteService);
//# sourceMappingURL=site.service.js.map