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
exports.AccessService = void 0;
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
const TTL_SEC = 60;
const key = (userId) => `access:user:${userId}`;
/**
 * Looks up a user's current status, roles and permissions (cached in Redis for 60 s).
 * Because guards use this instead of the roles inside the JWT, a role change or a block
 * takes effect on the very next request once `invalidate()` is called.
 */
let AccessService = class AccessService {
    prisma;
    redis;
    constructor(prisma, redis) {
        this.prisma = prisma;
        this.redis = redis;
    }
    async get(userId) {
        const cached = await this.redis.get(key(userId));
        if (cached)
            return JSON.parse(cached);
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: {
                status: true,
                roles: {
                    select: {
                        role: {
                            select: {
                                key: true,
                                permissions: { select: { permission: { select: { key: true } } } },
                            },
                        },
                    },
                },
            },
        });
        if (!user)
            return null;
        const roles = user.roles.map((r) => r.role.key).sort();
        // Super Admin always holds every permission, including ones added later.
        const permissions = roles.includes(shared_1.SUPER_ADMIN)
            ? (await this.prisma.permission.findMany({ select: { key: true } })).map((p) => p.key).sort()
            : [
                ...new Set(user.roles.flatMap((r) => r.role.permissions.map((p) => p.permission.key))),
            ].sort();
        const access = { status: user.status, roles, permissions };
        await this.redis.set(key(userId), JSON.stringify(access), 'EX', TTL_SEC);
        return access;
    }
    async invalidate(userId) {
        await this.redis.del(key(userId));
    }
};
exports.AccessService = AccessService;
exports.AccessService = AccessService = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Inject)(redis_module_1.REDIS)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService, Function])
], AccessService);
//# sourceMappingURL=access.service.js.map