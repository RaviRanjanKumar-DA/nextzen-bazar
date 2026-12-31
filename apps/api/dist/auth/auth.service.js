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
exports.AuthService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const client_1 = require("@prisma/client");
const shared_1 = require("@nextzen/shared");
const redis_module_1 = require("../redis/redis.module");
const password_1 = require("./password");
const alerts_service_1 = require("../alerts/alerts.service");
const audit_service_1 = require("../audit/audit.service");
const prisma_service_1 = require("../prisma/prisma.service");
const google_verifier_1 = require("./google.verifier");
const otp_service_1 = require("./otp.service");
const token_service_1 = require("./token.service");
const two_factor_service_1 = require("./two-factor.service");
const userInclude = { roles: { include: { role: true } } };
let AuthService = class AuthService {
    prisma;
    otp;
    tokens;
    google;
    twoFactor;
    audit;
    alerts;
    redis;
    constructor(prisma, otp, tokens, google, twoFactor, audit, alerts, redis) {
        this.prisma = prisma;
        this.otp = otp;
        this.tokens = tokens;
        this.google = google;
        this.twoFactor = twoFactor;
        this.audit = audit;
        this.alerts = alerts;
        this.redis = redis;
    }
    /**
     * Staff login with mobile + password. Same message for every failure (no hint whether
     * the number exists); 5 wrong tries lock the number for 15 minutes.
     */
    async loginWithPassword(phone, password, client) {
        const lockKey = `pwd:fail:${phone}`;
        const fails = Number(await this.redis.get(lockKey)) || 0;
        if (fails >= 5)
            throw new common_1.HttpException('Too many wrong passwords. Try again in 15 minutes or log in with an OTP.', common_1.HttpStatus.TOO_MANY_REQUESTS);
        const user = await this.prisma.user.findUnique({ where: { phone }, include: userInclude });
        if (!(await (0, password_1.verifyPassword)(password, user?.passwordHash ?? null)) || !user) {
            await this.redis.multi().incr(lockKey).expire(lockKey, 900).exec();
            if (user)
                await this.audit.record({
                    action: 'auth.login.password_failed',
                    entityType: 'user',
                    entityId: user.id,
                    actorId: user.id,
                });
            throw new common_1.UnauthorizedException('Wrong mobile number or password');
        }
        await this.redis.del(lockKey);
        return this.finishLogin(user, false, 'auth.login.password', client);
    }
    /** Staff set or change their password; other devices are logged out. */
    async changePassword(userId, sessionId, b) {
        const user = await this.prisma.user.findUniqueOrThrow({
            where: { id: userId },
            include: userInclude,
        });
        if (!(0, shared_1.isStaff)(user.roles.map((r) => r.role.key)))
            throw new common_1.ForbiddenException('Password login is for staff accounts');
        if (user.passwordHash && !(await (0, password_1.verifyPassword)(b.currentPassword ?? '', user.passwordHash)))
            throw new common_1.BadRequestException('Current password is wrong');
        await this.prisma.$transaction(async (tx) => {
            await tx.user.update({
                where: { id: userId },
                data: { passwordHash: await (0, password_1.hashPassword)(b.newPassword), passwordSetAt: new Date() },
            });
            await this.audit.record({
                action: user.passwordHash ? 'auth.password.change' : 'auth.password.set',
                entityType: 'user',
                entityId: userId,
            }, tx);
        });
        return this.tokens.revokeAll(userId, sessionId);
    }
    async loginWithOtp(phone, code, client) {
        await this.otp.verify(phone, code);
        let isNewUser = false;
        let user = await this.prisma.user.findUnique({ where: { phone }, include: userInclude });
        if (!user) {
            user = await this.createUser({ phone, phoneVerifiedAt: new Date() }, { provider: 'phone', providerId: phone });
            isNewUser = true;
        }
        else if (!user.phoneVerifiedAt) {
            await this.prisma.user.update({
                where: { id: user.id },
                data: { phoneVerifiedAt: new Date() },
            });
        }
        return this.finishLogin(user, isNewUser, 'auth.login.otp', client);
    }
    async loginWithGoogle(idToken, client) {
        const g = await this.google.verify(idToken);
        if (!g.emailVerified)
            throw new common_1.UnauthorizedException('Your Google email is not verified');
        let isNewUser = false;
        const identity = await this.prisma.userIdentity.findUnique({
            where: { provider_providerId: { provider: 'google', providerId: g.sub } },
            include: { user: { include: userInclude } },
        });
        let user = identity?.user ?? null;
        if (!user) {
            // Same verified email already registered → link Google to that account.
            const byEmail = await this.prisma.user.findUnique({
                where: { email: g.email },
                include: userInclude,
            });
            if (byEmail) {
                await this.prisma.userIdentity.create({
                    data: { userId: byEmail.id, provider: 'google', providerId: g.sub },
                });
                user = byEmail;
            }
            else {
                user = await this.createUser({ email: g.email, emailVerifiedAt: new Date(), name: g.name }, { provider: 'google', providerId: g.sub });
                isNewUser = true;
            }
        }
        return this.finishLogin(user, isNewUser, 'auth.login.google', client);
    }
    async refresh(refreshToken, client) {
        const { userId, familyId, oldId } = await this.tokens.consume(refreshToken);
        const user = await this.prisma.user.findUniqueOrThrow({
            where: { id: userId },
            include: userInclude,
        });
        this.assertActive(user);
        const roles = user.roles.map((r) => r.role.key);
        const { refreshId, ...tokens } = await this.tokens.issue(user.id, roles, client, familyId);
        await this.tokens.linkReplacement(oldId, refreshId);
        return { ...tokens, user: this.toAuthUser(user), isNewUser: false };
    }
    /** Second step of a login when 2-step verification is on. */
    async verifyTwoFactor(token, code, client) {
        const c = await this.twoFactor.completeChallenge(token, code);
        const user = await this.prisma.user.findUniqueOrThrow({
            where: { id: c.userId },
            include: userInclude,
        });
        return this.issueLogin(user, c.isNewUser, `${c.action}.2fa`, client);
    }
    async updateProfile(userId, body) {
        const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
        const data = {};
        if (body.name !== undefined)
            data.name = body.name;
        if (body.locale !== undefined)
            data.locale = body.locale;
        if (body.whatsappAlerts !== undefined)
            data.whatsappAlerts = body.whatsappAlerts;
        if (body.email !== undefined) {
            const email = body.email || null;
            if (!email && !user.phone)
                throw new common_1.BadRequestException('Add a mobile number before removing your email');
            if (email !== user.email) {
                data.email = email;
                data.emailVerifiedAt = null; // verified again in Step 26 (email links)
            }
        }
        const changed = Object.keys(data).filter((k) => k !== 'emailVerifiedAt');
        if (changed.length) {
            try {
                await this.prisma.$transaction(async (tx) => {
                    await tx.user.update({ where: { id: userId }, data });
                    await this.audit.record({
                        action: 'user.profile.update',
                        entityType: 'user',
                        entityId: userId,
                        before: Object.fromEntries(changed.map((k) => [k, user[k]])),
                        after: Object.fromEntries(changed.map((k) => [k, data[k]])),
                    }, tx);
                });
            }
            catch (e) {
                if (e instanceof client_1.Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
                    throw new common_1.ConflictException('This email is already used by another account');
                throw e;
            }
        }
        return this.me(userId);
    }
    async logout(refreshToken) {
        await this.tokens.revokeByToken(refreshToken);
    }
    async me(userId) {
        const user = await this.prisma.user.findUnique({ where: { id: userId }, include: userInclude });
        if (!user)
            throw new common_1.UnauthorizedException('Session expired. Please log in again.');
        this.assertActive(user);
        return this.toAuthUser(user);
    }
    // ─── helpers ───
    /** New users get: identity, customer role, empty wallet, referral code — in one transaction. */
    async createUser(data, identity) {
        const customer = await this.prisma.role.findUniqueOrThrow({ where: { key: 'customer' } });
        return this.prisma.user.create({
            data: {
                ...data,
                referralCode: (0, node_crypto_1.randomBytes)(5).toString('hex').toUpperCase().slice(0, 8),
                identities: { create: identity },
                roles: { create: { roleId: customer.id } },
                wallet: { create: {} },
            },
            include: userInclude,
        });
    }
    /** Asks for the authenticator code first when 2-step verification is on. */
    async finishLogin(user, isNewUser, action, client) {
        this.assertActive(user);
        if (user.totpEnabledAt)
            return this.twoFactor.createChallenge({ userId: user.id, isNewUser, action });
        return this.issueLogin(user, isNewUser, action, client);
    }
    async issueLogin(user, isNewUser, action, client) {
        this.assertActive(user);
        const otherDevices = await this.prisma.refreshToken.count({
            where: { userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
        });
        const roles = user.roles.map((r) => r.role.key);
        const [{ refreshId: _refreshId, ...tokens }] = await Promise.all([
            this.tokens.issue(user.id, roles, client),
            this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
            this.prisma.auditLog.create({
                data: {
                    actorId: user.id,
                    action,
                    entityType: 'user',
                    entityId: user.id,
                    ip: client.ip?.slice(0, 45),
                    after: { isNewUser },
                },
            }),
        ]);
        if (otherDevices > 0)
            await this.alerts.add(this.prisma, 'new_login', user.id, {
                path: '/account',
                vars: { device: (0, shared_1.deviceName)(client.userAgent) },
            });
        return { ...tokens, user: this.toAuthUser(user), isNewUser };
    }
    assertActive(user) {
        if (user.status !== 'active')
            throw new common_1.ForbiddenException('This account is blocked. Please contact support.');
    }
    toAuthUser(u) {
        return {
            id: u.id,
            phone: u.phone,
            email: u.email,
            name: u.name,
            locale: u.locale,
            roles: u.roles.map((r) => r.role.key).sort(),
            twoFactorEnabled: Boolean(u.totpEnabledAt),
            hasPassword: Boolean(u.passwordHash),
            whatsappAlerts: u.whatsappAlerts,
        };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __param(7, (0, common_1.Inject)(redis_module_1.REDIS)),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        otp_service_1.OtpService,
        token_service_1.TokenService,
        google_verifier_1.GoogleVerifier,
        two_factor_service_1.TwoFactorService,
        audit_service_1.AuditService,
        alerts_service_1.AlertsService, Function])
], AuthService);
//# sourceMappingURL=auth.service.js.map