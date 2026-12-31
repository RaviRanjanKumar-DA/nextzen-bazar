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
exports.AuthController = void 0;
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const shared_1 = require("@nextzen/shared");
const audit_service_1 = require("../audit/audit.service");
const zod_pipe_1 = require("../common/zod.pipe");
const auth_service_1 = require("./auth.service");
const decorators_1 = require("../access/decorators");
const otp_service_1 = require("./otp.service");
const token_service_1 = require("./token.service");
const two_factor_service_1 = require("./two-factor.service");
function client(req) {
    return { ip: req.ip ?? req.socket.remoteAddress, userAgent: req.headers['user-agent'] };
}
let AuthController = class AuthController {
    auth;
    otp;
    tokens;
    twoFactor;
    audit;
    constructor(auth, otp, tokens, twoFactor, audit) {
        this.auth = auth;
        this.otp = otp;
        this.tokens = tokens;
        this.twoFactor = twoFactor;
        this.audit = audit;
    }
    async requestOtp(body, req) {
        const r = await this.otp.request(body.phone, body.channel, client(req).ip ?? 'unknown');
        return { sent: true, phone: body.phone, ...r };
    }
    verifyOtp(body, req) {
        return this.auth.loginWithOtp(body.phone, body.code, client(req));
    }
    loginWithPassword(b, req) {
        return this.auth.loginWithPassword(b.phone, b.password, client(req));
    }
    async changePassword(user, b) {
        const ended = await this.auth.changePassword(user.id, user.sessionId, b);
        return { ok: true, endedOtherDevices: ended };
    }
    google(body, req) {
        return this.auth.loginWithGoogle(body.idToken, client(req));
    }
    refresh(body, req) {
        return this.auth.refresh(body.refreshToken, client(req));
    }
    async logout(body) {
        await this.auth.logout(body.refreshToken);
        return { ok: true };
    }
    async me(user) {
        return { ...(await this.auth.me(user.id)), permissions: user.permissions };
    }
    async updateMe(user, body) {
        return { ...(await this.auth.updateProfile(user.id, body)), permissions: user.permissions };
    }
    // ─── 2-step verification ───
    verifyTwoFactor(b, req) {
        return this.auth.verifyTwoFactor(b.challengeToken, b.code, client(req));
    }
    setupTwoFactor(user) {
        return this.twoFactor.setup(user.id);
    }
    enableTwoFactor(user, b) {
        return this.twoFactor.enable(user.id, b.code);
    }
    async disableTwoFactor(user, b) {
        await this.twoFactor.disable(user.id, b.code);
        return { ok: true };
    }
    // ─── logged-in devices ───
    sessions(user) {
        return this.tokens.sessions(user.id, user.sessionId);
    }
    async endSession(user, id) {
        if (!(await this.tokens.revokeSession(user.id, id)))
            throw new common_1.NotFoundException('This device is already logged out');
        await this.audit.record({ action: 'auth.session.revoke', entityType: 'session', entityId: id });
        return { ok: true };
    }
    async endAllSessions(user, b) {
        const ended = await this.tokens.revokeAll(user.id, b.keepCurrent ? user.sessionId : undefined);
        await this.audit.record({
            action: 'auth.session.revoke_all',
            entityType: 'user',
            entityId: user.id,
            after: { ended, keepCurrent: b.keepCurrent },
        });
        return { ended };
    }
};
exports.AuthController = AuthController;
__decorate([
    (0, common_1.Post)('otp/request'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.Public)(),
    (0, decorators_1.RateLimit)({ limit: 20, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({ summary: 'Send a login code to a mobile number (SMS or WhatsApp)' }),
    (0, swagger_1.ApiBody)({ schema: { example: { phone: '9876543210', channel: 'sms' } } }),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.otpRequestSchema))),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "requestOtp", null);
__decorate([
    (0, common_1.Post)('otp/verify'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.Public)(),
    (0, decorators_1.RateLimit)({ limit: 20, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({ summary: 'Log in (or sign up) with the code. Returns tokens + user.' }),
    (0, swagger_1.ApiBody)({ schema: { example: { phone: '9876543210', code: '123456' } } }),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.otpVerifySchema))),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "verifyOtp", null);
__decorate([
    (0, common_1.Post)('password'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.Public)(),
    (0, decorators_1.RateLimit)({ limit: 10, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({ summary: 'Staff login with mobile number + password' }),
    (0, swagger_1.ApiBody)({ schema: { example: { phone: '9876543210', password: '••••••••' } } }),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.passwordLoginSchema))),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "loginWithPassword", null);
__decorate([
    (0, common_1.Post)('password/change'),
    (0, common_1.HttpCode)(200),
    (0, swagger_1.ApiBearerAuth)(),
    (0, decorators_1.RateLimit)({ limit: 10, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({ summary: 'Set or change your password (staff); logs out other devices' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.passwordChangeSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "changePassword", null);
__decorate([
    (0, common_1.Post)('google'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.Public)(),
    (0, decorators_1.RateLimit)({ limit: 20, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({ summary: 'Log in with a Google ID token' }),
    (0, swagger_1.ApiBody)({ schema: { example: { idToken: 'mock:you@example.com:Your Name' } } }),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.googleLoginSchema))),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "google", null);
__decorate([
    (0, common_1.Post)('refresh'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.Public)(),
    (0, decorators_1.RateLimit)({ limit: 20, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({ summary: 'Swap a refresh token for a new token pair (rotation)' }),
    (0, swagger_1.ApiBody)({ schema: { example: { refreshToken: '…' } } }),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.refreshSchema))),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "refresh", null);
__decorate([
    (0, common_1.Post)('logout'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.Public)(),
    (0, decorators_1.RateLimit)({ limit: 20, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({ summary: 'Log out this device (revokes its refresh tokens)' }),
    (0, swagger_1.ApiBody)({ schema: { example: { refreshToken: '…' } } }),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.refreshSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "logout", null);
__decorate([
    (0, common_1.Get)('me'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Current user with roles and permissions' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "me", null);
__decorate([
    (0, common_1.Patch)('me'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Edit your name, email or language' }),
    (0, swagger_1.ApiBody)({ schema: { example: { name: 'Ravi Kumar', email: 'ravi@example.com', locale: 'hi' } } }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.profileUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "updateMe", null);
__decorate([
    (0, common_1.Post)('2fa/verify'),
    (0, common_1.HttpCode)(200),
    (0, decorators_1.Public)(),
    (0, decorators_1.RateLimit)({ limit: 10, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({
        summary: 'Finish a login with the 6-digit authenticator code (or a recovery code)',
    }),
    (0, swagger_1.ApiBody)({ schema: { example: { challengeToken: '…', code: '123456' } } }),
    __param(0, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.twoFactorVerifySchema))),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "verifyTwoFactor", null);
__decorate([
    (0, common_1.Post)('2fa/setup'),
    (0, common_1.HttpCode)(200),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Start 2-step setup: returns the secret and QR link (valid 10 min)' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "setupTwoFactor", null);
__decorate([
    (0, common_1.Post)('2fa/enable'),
    (0, common_1.HttpCode)(200),
    (0, swagger_1.ApiBearerAuth)(),
    (0, decorators_1.RateLimit)({ limit: 10, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({ summary: 'Confirm with the first code; returns 8 one-time recovery codes' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.twoFactorCodeSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "enableTwoFactor", null);
__decorate([
    (0, common_1.Post)('2fa/disable'),
    (0, common_1.HttpCode)(200),
    (0, swagger_1.ApiBearerAuth)(),
    (0, decorators_1.RateLimit)({ limit: 10, windowSec: 60 }),
    (0, swagger_1.ApiOperation)({ summary: 'Turn 2-step off (needs a current code or a recovery code)' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.twoFactorCodeSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "disableTwoFactor", null);
__decorate([
    (0, common_1.Get)('sessions'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Devices where you are logged in' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "sessions", null);
__decorate([
    (0, common_1.Delete)('sessions/:id'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Log out one device' }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "endSession", null);
__decorate([
    (0, common_1.Post)('sessions/logout-all'),
    (0, common_1.HttpCode)(200),
    (0, swagger_1.ApiBearerAuth)(),
    (0, swagger_1.ApiOperation)({ summary: 'Log out everywhere (keepCurrent: stay logged in on this device)' }),
    (0, swagger_1.ApiBody)({ schema: { example: { keepCurrent: true } } }),
    __param(0, (0, decorators_1.CurrentUser)()),
    __param(1, (0, common_1.Body)(new zod_pipe_1.ZodPipe(shared_1.logoutAllSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], AuthController.prototype, "endAllSessions", null);
exports.AuthController = AuthController = __decorate([
    (0, swagger_1.ApiTags)('auth'),
    (0, common_1.Controller)('auth'),
    __metadata("design:paramtypes", [auth_service_1.AuthService,
        otp_service_1.OtpService,
        token_service_1.TokenService,
        two_factor_service_1.TwoFactorService,
        audit_service_1.AuditService])
], AuthController);
//# sourceMappingURL=auth.controller.js.map