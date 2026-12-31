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
exports.TwoFactorService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const shared_1 = require("@nextzen/shared");
const audit_service_1 = require("../audit/audit.service");
const crypto_1 = require("../common/crypto");
const env_1 = require("../config/env");
const prisma_service_1 = require("../prisma/prisma.service");
const redis_module_1 = require("../redis/redis.module");
const totp_1 = require("./totp");
const SETUP_TTL = 600;
const CHALLENGE_TTL = 300;
const MAX_TRIES = 5;
const setupKey = (userId) => `2fa:setup:${userId}`;
const challengeKey = (hash) => `2fa:challenge:${hash}`;
/**
 * 2-step verification with an authenticator app.
 * Login with 2-step on: phone/Google → short-lived challenge → 6-digit code → tokens.
 */
let TwoFactorService = class TwoFactorService {
    env;
    redis;
    prisma;
    audit;
    constructor(env, redis, prisma, audit) {
        this.env = env;
        this.redis = redis;
        this.prisma = prisma;
        this.audit = audit;
    }
    async setup(userId) {
        const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
        if (user.totpEnabledAt)
            throw new common_1.ConflictException('2-step verification is already on');
        const secret = (0, totp_1.newTotpSecret)();
        await this.redis.set(setupKey(userId), this.encrypt(secret), 'EX', SETUP_TTL);
        const account = user.phone ?? user.email ?? user.id.slice(0, 8);
        return { secret, otpauthUrl: (0, totp_1.otpauthUrl)(secret, account, shared_1.APP_NAME), expiresInSec: SETUP_TTL };
    }
    /** Confirms the app works (first code), turns 2-step on and returns one-time recovery codes. */
    async enable(userId, code) {
        const pending = await this.redis.get(setupKey(userId));
        if (!pending)
            throw new common_1.BadRequestException('Setup expired. Please start again.');
        const secret = (0, crypto_1.decryptSecret)(pending, this.env.ENCRYPTION_KEY);
        const step = (0, totp_1.verifyTotp)(secret, code);
        if (step === null)
            throw new common_1.BadRequestException('Wrong code. Check the time on your phone and try again.');
        await this.redis.set(`2fa:used:${userId}:${step}`, '1', 'EX', 120);
        const recoveryCodes = (0, totp_1.newRecoveryCodes)();
        await this.prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: userId },
                data: {
                    totpSecretEnc: this.encrypt(secret),
                    totpEnabledAt: new Date(),
                    totpRecovery: recoveryCodes.map((c) => this.hashRecovery(c)),
                },
            });
            await this.audit.record({ action: 'auth.2fa.enable', entityType: 'user', entityId: userId, actorId: userId }, tx);
        });
        await this.redis.del(setupKey(userId));
        return { recoveryCodes };
    }
    async disable(userId, code) {
        const user = await this.load(userId);
        if (!user.totpEnabledAt)
            return;
        if (!(await this.check(user, code)))
            throw new common_1.BadRequestException('Wrong code');
        await this.clear(userId, 'auth.2fa.disable', userId);
    }
    /** Staff lost their phone: an admin turns 2-step off so they can set it up again. */
    async reset(userId, actorId) {
        await this.clear(userId, 'auth.2fa.reset', actorId);
    }
    async createChallenge(data) {
        const token = (0, node_crypto_1.randomBytes)(32).toString('base64url');
        const value = { ...data, tries: 0 };
        await this.redis.set(challengeKey(this.hash(token)), JSON.stringify(value), 'EX', CHALLENGE_TTL);
        return { twoFactorRequired: true, challengeToken: token, expiresInSec: CHALLENGE_TTL };
    }
    /** Checks the code for a login challenge. Returns the pending login, or throws. */
    async completeChallenge(token, code) {
        const key = challengeKey(this.hash(token));
        const raw = await this.redis.get(key);
        if (!raw)
            throw new common_1.UnauthorizedException('This login has expired. Please log in again.');
        const data = JSON.parse(raw);
        const user = await this.load(data.userId);
        if (user.totpEnabledAt && !(await this.check(user, code))) {
            data.tries += 1;
            if (data.tries >= MAX_TRIES) {
                await this.redis.del(key);
                throw new common_1.UnauthorizedException('Too many wrong codes. Please log in again.');
            }
            await this.redis.set(key, JSON.stringify(data), 'KEEPTTL');
            throw new common_1.UnauthorizedException(`Wrong code. ${MAX_TRIES - data.tries} tries left.`);
        }
        await this.redis.del(key);
        return data;
    }
    /** Accepts a fresh authenticator code (each code only once) or an unused recovery code. */
    async check(user, code) {
        if (!user.totpSecretEnc)
            return false;
        if (/^\d{6}$/.test(code)) {
            const step = (0, totp_1.verifyTotp)((0, crypto_1.decryptSecret)(user.totpSecretEnc, this.env.ENCRYPTION_KEY), code);
            if (step === null)
                return false;
            const fresh = await this.redis.set(`2fa:used:${user.id}:${step}`, '1', 'EX', 120, 'NX');
            return fresh === 'OK';
        }
        const h = this.hashRecovery(code);
        if (!user.totpRecovery.includes(h))
            return false;
        await this.prisma.user.update({
            where: { id: user.id },
            data: { totpRecovery: user.totpRecovery.filter((x) => x !== h) },
        });
        await this.audit.record({
            action: 'auth.2fa.recovery_used',
            entityType: 'user',
            entityId: user.id,
            actorId: user.id,
            after: { left: user.totpRecovery.length - 1 },
        });
        return true;
    }
    async clear(userId, action, actorId) {
        await this.prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: userId },
                data: { totpSecretEnc: null, totpEnabledAt: null, totpRecovery: [] },
            });
            await this.audit.record({ action, entityType: 'user', entityId: userId, actorId }, tx);
        });
    }
    load(userId) {
        return this.prisma.user.findUniqueOrThrow({
            where: { id: userId },
            select: { id: true, totpSecretEnc: true, totpEnabledAt: true, totpRecovery: true },
        });
    }
    encrypt(s) {
        return (0, crypto_1.encryptSecret)(s, this.env.ENCRYPTION_KEY);
    }
    hash(s) {
        return (0, node_crypto_1.createHmac)('sha256', this.env.JWT_REFRESH_SECRET).update(s).digest('hex');
    }
    hashRecovery(code) {
        return this.hash(`recovery:${(0, totp_1.normaliseRecovery)(code)}`);
    }
};
exports.TwoFactorService = TwoFactorService;
exports.TwoFactorService = TwoFactorService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(env_1.ENV)),
    __param(1, (0, common_1.Inject)(redis_module_1.REDIS)),
    __metadata("design:paramtypes", [Object, Function, prisma_service_1.PrismaService,
        audit_service_1.AuditService])
], TwoFactorService);
//# sourceMappingURL=two-factor.service.js.map