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
exports.GoogleVerifier = void 0;
const common_1 = require("@nestjs/common");
const google_auth_library_1 = require("google-auth-library");
const env_1 = require("../config/env");
/**
 * Verifies a Google ID token (from Google Sign-In on web/app).
 * With no GOOGLE_CLIENT_ID outside production, accepts mock tokens "mock:<email>:<name>" for local testing.
 */
let GoogleVerifier = class GoogleVerifier {
    env;
    client;
    constructor(env) {
        this.env = env;
        this.client = env.GOOGLE_CLIENT_ID ? new google_auth_library_1.OAuth2Client(env.GOOGLE_CLIENT_ID) : null;
    }
    async verify(idToken) {
        if (!this.client) {
            if (this.env.NODE_ENV === 'production')
                throw new common_1.UnauthorizedException('Google login is not configured');
            const m = /^mock:([^:]+@[^:]+):?(.*)$/.exec(idToken);
            if (!m)
                throw new common_1.UnauthorizedException('Invalid Google token');
            const email = m[1].toLowerCase();
            return { sub: `mock-${email}`, email, emailVerified: true, name: m[2] || null };
        }
        try {
            const ticket = await this.client.verifyIdToken({
                idToken,
                audience: this.env.GOOGLE_CLIENT_ID,
            });
            const p = ticket.getPayload();
            if (!p?.sub || !p.email)
                throw new Error('missing claims');
            return {
                sub: p.sub,
                email: p.email.toLowerCase(),
                emailVerified: !!p.email_verified,
                name: p.name ?? null,
            };
        }
        catch {
            throw new common_1.UnauthorizedException('Invalid Google token');
        }
    }
};
exports.GoogleVerifier = GoogleVerifier;
exports.GoogleVerifier = GoogleVerifier = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(env_1.ENV)),
    __metadata("design:paramtypes", [Object])
], GoogleVerifier);
//# sourceMappingURL=google.verifier.js.map