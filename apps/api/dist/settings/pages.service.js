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
exports.PagesService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
const page_drafts_1 = require("./page-drafts");
const key = (slug) => `page.${slug}`;
const cacheKey = (slug) => `site:page:${slug}`;
/** Privacy, Terms, Refund, Shipping, Cancellation and About — Hindi + English, edited in Admin. */
let PagesService = class PagesService {
    prisma;
    audit;
    redis;
    constructor(prisma, audit, redis) {
        this.prisma = prisma;
        this.audit = audit;
        this.redis = redis;
    }
    async get(slug) {
        const cached = await this.redis.get(cacheKey(slug));
        if (cached)
            return JSON.parse(cached);
        const row = await this.prisma.appSetting.findUnique({ where: { key: key(slug) } });
        const parsed = shared_1.pageContentSchema.safeParse(row?.value);
        const page = parsed.success
            ? { slug, ...parsed.data, isDraft: false, updatedAt: row.updatedAt.toISOString() }
            : { slug, ...page_drafts_1.PAGE_DRAFTS[slug], isDraft: true, updatedAt: null };
        await this.redis.set(cacheKey(slug), JSON.stringify(page), 'EX', 300);
        return page;
    }
    async list() {
        const pages = await Promise.all(shared_1.PAGE_SLUGS.map((s) => this.get(s)));
        return pages.map((p) => ({
            slug: p.slug,
            title: p.en.title,
            titleHi: p.hi.title,
            isDraft: p.isDraft,
            updatedAt: p.updatedAt,
        }));
    }
    async update(actorId, slug, value) {
        const before = await this.get(slug);
        await this.prisma.$transaction(async (tx) => {
            await tx.appSetting.upsert({
                where: { key: key(slug) },
                update: { value, updatedBy: actorId },
                create: { key: key(slug), value, updatedBy: actorId },
            });
            await this.audit.record({
                action: 'settings.page.update',
                entityType: 'setting',
                entityId: key(slug),
                before: before.isDraft ? { draft: true } : { hi: before.hi, en: before.en },
                after: value,
            }, tx);
        });
        await this.redis.del(cacheKey(slug));
        return this.get(slug);
    }
};
exports.PagesService = PagesService;
exports.PagesService = PagesService = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, common_1.Inject)(redis_module_1.REDIS)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        audit_service_1.AuditService, Function])
], PagesService);
//# sourceMappingURL=pages.service.js.map