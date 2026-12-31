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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TokenService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
const revokedKey = (sid) => `session:revoked:${sid}`;
/**
 * Access token: short-lived JWT (HS256) carrying user id + roles.
 * Refresh token: random opaque string, stored only as an HMAC, rotated on every use.
 * Re-using an already-rotated refresh token revokes the whole token family (theft protection).
 */
let TokenService = class TokenService {
    env;
    prisma;
    redis;
    constructor(env, prisma, redis) {
        this.env = env;
        this.prisma = prisma;
        this.redis = redis;
    }
    signAccess(userId, roles, sid) {
        const payload = { sub: userId, roles, sid, typ: 'access' };
        return jsonwebtoken_1.default.sign(payload, this.env.JWT_ACCESS_SECRET, {
            algorithm: 'HS256',
            expiresIn: this.env.JWT_ACCESS_TTL,
            issuer: 'nextzen-api',
        });
    }
    verifyAccess(token) {
        try {
            const p = jsonwebtoken_1.default.verify(token, this.env.JWT_ACCESS_SECRET, {
                algorithms: ['HS256'],
                issuer: 'nextzen-api',
            });
            if (p.typ !== 'access')
                throw new Error('wrong type');
            return p;
        }
        catch {
            throw new common_1.UnauthorizedException('Session expired. Please log in again.');
        }
    }
    /** New login → new token family. */
    async issue(userId, roles, client, familyId = (0, node_crypto_1.randomUUID)()) {
        const refreshToken = (0, node_crypto_1.randomBytes)(48).toString('base64url');
        const expiresAt = new Date(Date.now() + this.env.JWT_REFRESH_TTL * 1000);
        const row = await this.prisma.refreshToken.create({
            data: {
                userId,
                familyId,
                tokenHash: this.hash(refreshToken),
                expiresAt,
                ip: client.ip?.slice(0, 45),
                userAgent: client.userAgent?.slice(0, 255),
            },
        });
        return {
            accessToken: this.signAccess(userId, roles, familyId),
            accessTokenExpiresIn: this.env.JWT_ACCESS_TTL,
            refreshToken,
            refreshTokenExpiresAt: expiresAt.toISOString(),
            refreshId: row.id,
        };
    }
    /** Validates and rotates a refresh token. Returns the user id; caller issues the new pair. */
    async consume(refreshToken) {
        const row = await this.prisma.refreshToken.findUnique({
            where: { tokenHash: this.hash(refreshToken) },
        });
        if (!row)
            throw new common_1.UnauthorizedException('Session expired. Please log in again.');
        if (row.revokedAt) {
            // Reuse of a rotated token → likely stolen. Kill the whole family.
            await this.revokeFamily(row.familyId);
            await this.prisma.auditLog.create({
                data: {
                    actorId: row.userId,
                    action: 'auth.refresh.reuse_detected',
                    entityType: 'refresh_token',
                    entityId: row.familyId,
                },
            });
            throw new common_1.UnauthorizedException('Session expired. Please log in again.');
        }
        if (row.expiresAt <= new Date())
            throw new common_1.UnauthorizedException('Session expired. Please log in again.');
        // Atomic claim: only one concurrent request can rotate this token.
        const claimed = await this.prisma.refreshToken.updateMany({
            where: { id: row.id, revokedAt: null },
            data: { revokedAt: new Date() },
        });
        if (claimed.count !== 1) {
            await this.revokeFamily(row.familyId);
            throw new common_1.UnauthorizedException('Session expired. Please log in again.');
        }
        return { userId: row.userId, familyId: row.familyId, oldId: row.id };
    }
    async linkReplacement(oldId, newId) {
        await this.prisma.refreshToken.update({ where: { id: oldId }, data: { replacedById: newId } });
    }
    async revokeByToken(refreshToken) {
        const row = await this.prisma.refreshToken.findUnique({
            where: { tokenHash: this.hash(refreshToken) },
        });
        if (row)
            await this.revokeFamily(row.familyId);
    }
    /** True when the device was logged out — its access token stops working at once. */
    async isRevoked(sid) {
        return (await this.redis.exists(revokedKey(sid))) === 1;
    }
    /** Active devices for a user, newest first. */
    async sessions(userId, currentSid) {
        const live = await this.prisma.refreshToken.findMany({
            where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
            orderBy: { createdAt: 'desc' },
        });
        if (!live.length)
            return [];
        const firsts = await this.prisma.refreshToken.groupBy({
            by: ['familyId'],
            where: { familyId: { in: live.map((t) => t.familyId) } },
            _min: { createdAt: true },
        });
        const signedIn = new Map(firsts.map((f) => [f.familyId, f._min.createdAt]));
        const seen = new Set();
        return live
            .filter((t) => !seen.has(t.familyId) && seen.add(t.familyId))
            .map((t) => ({
            id: t.familyId,
            userAgent: t.userAgent,
            ip: t.ip,
            signedInAt: (signedIn.get(t.familyId) ?? t.createdAt).toISOString(),
            lastActiveAt: t.createdAt.toISOString(),
            current: t.familyId === currentSid,
        }));
    }
    /** Logs out one device of this user. Returns false if it isn't theirs / already ended. */
    async revokeSession(userId, familyId) {
        const n = await this.prisma.refreshToken.count({
            where: { userId, familyId, revokedAt: null },
        });
        if (!n)
            return false;
        await this.revokeFamily(familyId);
        return true;
    }
    /** Logs out every device of a user (optionally keeping one). Returns how many ended. */
    async revokeAll(userId, keepSid) {
        const rows = await this.prisma.refreshToken.findMany({
            where: { userId, revokedAt: null, ...(keepSid ? { familyId: { not: keepSid } } : {}) },
            select: { familyId: true },
            distinct: ['familyId'],
        });
        for (const r of rows)
            await this.revokeFamily(r.familyId);
        return rows.length;
    }
    async revokeFamily(familyId) {
        await this.prisma.refreshToken.updateMany({
            where: { familyId, revokedAt: null },
            data: { revokedAt: new Date() },
        });
        // Access tokens live at most JWT_ACCESS_TTL; remember the logout that long.
        await this.redis.set(revokedKey(familyId), '1', 'EX', this.env.JWT_ACCESS_TTL);
    }
    hash(token) {
        return (0, node_crypto_1.createHmac)('sha256', this.env.JWT_REFRESH_SECRET).update(token).digest('hex');
    }
};
exports.TokenService = TokenService;
exports.TokenService = TokenService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(env_1.ENV)),
    __param(2, (0, common_1.Inject)(redis_module_1.REDIS)),
    __metadata("design:paramtypes", [Object, prisma_service_1.PrismaService, Function])
], TokenService);
//# sourceMappingURL=token.service.js.map