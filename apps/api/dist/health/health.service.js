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
exports.HealthService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
/** Pings Postgres (via Prisma) and Redis. */
let HealthService = class HealthService {
    prisma;
    redis;
    constructor(prisma, redis) {
        this.prisma = prisma;
        this.redis = redis;
    }
    async check() {
        const [database, redis] = await Promise.all([
            this.time(async () => {
                await this.prisma.$queryRaw `select 1`;
            }),
            this.time(async () => {
                const pong = await this.redis.ping();
                if (pong !== 'PONG')
                    throw new Error(`unexpected reply ${pong}`);
            }),
        ]);
        return { database, redis };
    }
    async time(fn) {
        const start = performance.now();
        try {
            await fn();
            return { ok: true, ms: Math.round(performance.now() - start) };
        }
        catch (e) {
            return {
                ok: false,
                ms: Math.round(performance.now() - start),
                error: e instanceof Error ? e.message.split('\n')[0] : String(e),
            };
        }
    }
};
exports.HealthService = HealthService;
exports.HealthService = HealthService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Inject)(redis_module_1.REDIS)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, Function])
], HealthService);
//# sourceMappingURL=health.service.js.map