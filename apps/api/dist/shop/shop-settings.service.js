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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ShopSettingsService = void 0;
const common_1 = require("@nestjs/common");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
/** Setting key and fallback for each field (keys are shared with the seed). */
const FIELDS = {
    commissionPercent: ['commission.default_percent', 10],
    deliveryPaise: ['delivery.fee_paise', 3000],
    freeDeliveryAbovePaise: ['delivery.free_above_paise', 49900],
    codEnabled: ['cod.enabled', true],
    codMaxPaise: ['cod.max_order_paise', 500000],
    onlineEnabled: ['online.enabled', true],
    returnDays: ['returns.days', 7],
};
const names = Object.keys(FIELDS);
/** Money rules of the shop: commission, delivery fee, cash-on-delivery limit. */
let ShopSettingsService = class ShopSettingsService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async get() {
        const rows = await this.prisma.appSetting.findMany({
            where: { key: { in: names.map((n) => FIELDS[n][0]) } },
        });
        const saved = new Map(rows.map((r) => [r.key, r.value]));
        return Object.fromEntries(names.map((n) => {
            const [key, fallback] = FIELDS[n];
            const v = saved.get(key);
            return [n, typeof v === typeof fallback ? v : fallback];
        }));
    }
    async update(actorId, value) {
        const before = await this.get();
        await this.prisma.$transaction(async (tx) => {
            for (const n of names) {
                const key = FIELDS[n][0];
                const data = { value: value[n], updatedBy: actorId };
                await tx.appSetting.upsert({ where: { key }, update: data, create: { key, ...data } });
            }
            await this.audit.record({
                action: 'settings.shop.update',
                entityType: 'setting',
                entityId: 'shop',
                before,
                after: value,
            }, tx);
        });
        return this.get();
    }
};
exports.ShopSettingsService = ShopSettingsService;
exports.ShopSettingsService = ShopSettingsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], ShopSettingsService);
//# sourceMappingURL=shop-settings.service.js.map