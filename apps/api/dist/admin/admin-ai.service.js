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
exports.AdminAiService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const audit_service_1 = require("../audit/audit.service");
const crypto_1 = require("../common/crypto");
const env_1 = require("../config/env");
const prisma_service_1 = require("../prisma/prisma.service");
const SETTINGS_KEY = 'ai.providers';
const integration = (id) => `ai:${id}`;
/**
 * AI provider keys. Keys are AES-256-GCM encrypted in integration_settings and never returned;
 * the screen only sees "has key" + last 4 characters. The AI Gateway (Steps 15–17) reads them
 * through credentials().
 */
let AdminAiService = class AdminAiService {
    prisma;
    audit;
    constructor(prisma, audit) {
        this.prisma = prisma;
        this.audit = audit;
    }
    async list() {
        const [keys, cfg] = await Promise.all([
            this.prisma.integrationSetting.findMany({
                where: { integration: { startsWith: 'ai:' }, key: 'api_key' },
            }),
            this.config(),
        ]);
        return shared_1.AI_PROVIDERS.map((p) => {
            const k = keys.find((x) => x.integration === integration(p.id));
            const c = cfg[p.id] ?? {};
            return {
                id: p.id,
                name: p.name,
                hasKey: Boolean(k),
                last4: k?.last4 ?? null,
                enabled: Boolean(k) && Boolean(c.enabled),
                model: c.model ?? '',
                baseUrl: c.baseUrl ?? '',
                label: c.label ?? '',
                updatedAt: k?.updatedAt.toISOString() ?? null,
            };
        });
    }
    async update(actorId, id, body) {
        const cfg = await this.config();
        const current = cfg[id] ?? {};
        const hasKey = Boolean(body.apiKey) ||
            Boolean(await this.prisma.integrationSetting.findUnique({
                where: { integration_key: { integration: integration(id), key: 'api_key' } },
            }));
        const next = {
            ...current,
            ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
            ...(body.model !== undefined ? { model: body.model } : {}),
            ...(body.baseUrl !== undefined ? { baseUrl: body.baseUrl } : {}),
            ...(body.label !== undefined ? { label: body.label } : {}),
        };
        if (next.enabled && !hasKey)
            throw new common_1.BadRequestException('Add an API key before turning this on');
        if (next.enabled && id === 'custom' && !next.baseUrl)
            throw new common_1.BadRequestException('Add the base URL for this provider');
        await this.prisma.$transaction(async (tx) => {
            if (body.apiKey) {
                const valueEnc = (0, crypto_1.encryptSecret)(body.apiKey, (0, env_1.loadEnv)().ENCRYPTION_KEY);
                await tx.integrationSetting.upsert({
                    where: { integration_key: { integration: integration(id), key: 'api_key' } },
                    update: { valueEnc, last4: (0, crypto_1.last4)(body.apiKey), updatedBy: actorId },
                    create: {
                        integration: integration(id),
                        key: 'api_key',
                        valueEnc,
                        last4: (0, crypto_1.last4)(body.apiKey),
                        updatedBy: actorId,
                    },
                });
            }
            await this.saveConfig(tx, actorId, { ...cfg, [id]: next });
            await this.audit.record({
                action: 'ai.provider.update',
                entityType: 'ai_provider',
                entityId: id,
                before: current,
                // never the key itself — only that it changed and its last 4
                after: {
                    ...next,
                    ...(body.apiKey ? { keyChanged: true, last4: (0, crypto_1.last4)(body.apiKey) } : {}),
                },
            }, tx);
        });
        return (await this.list()).find((p) => p.id === id);
    }
    async removeKey(actorId, id) {
        const cfg = await this.config();
        await this.prisma.$transaction(async (tx) => {
            await tx.integrationSetting.deleteMany({
                where: { integration: integration(id), key: 'api_key' },
            });
            await this.saveConfig(tx, actorId, { ...cfg, [id]: { ...cfg[id], enabled: false } });
            await this.audit.record({ action: 'ai.provider.key.delete', entityType: 'ai_provider', entityId: id }, tx);
        });
        return (await this.list()).find((p) => p.id === id);
    }
    /** Decrypted key + config for the AI Gateway. Server-side only — never sent to a client. */
    async credentials(id) {
        const row = await this.prisma.integrationSetting.findUnique({
            where: { integration_key: { integration: integration(id), key: 'api_key' } },
        });
        if (!row)
            return null;
        const c = (await this.config())[id] ?? {};
        return {
            apiKey: (0, crypto_1.decryptSecret)(row.valueEnc, (0, env_1.loadEnv)().ENCRYPTION_KEY),
            ...c,
            enabled: Boolean(c.enabled),
        };
    }
    async config() {
        const row = await this.prisma.appSetting.findUnique({ where: { key: SETTINGS_KEY } });
        return (row?.value ?? {});
    }
    saveConfig(tx, actorId, value) {
        return tx.appSetting.upsert({
            where: { key: SETTINGS_KEY },
            update: { value: value, updatedBy: actorId },
            create: { key: SETTINGS_KEY, value: value, updatedBy: actorId },
        });
    }
};
exports.AdminAiService = AdminAiService;
exports.AdminAiService = AdminAiService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], AdminAiService);
//# sourceMappingURL=admin-ai.service.js.map