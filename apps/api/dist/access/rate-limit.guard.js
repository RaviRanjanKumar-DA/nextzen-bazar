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
exports.RateLimitGuard = exports.DEFAULT_RATE_LIMIT = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const redis_module_1 = require("../redis/redis.module");
const client_ip_1 = require("./client-ip");
const decorators_1 = require("./decorators");
/** Default: 120 requests/minute per IP, per route. Routes can tighten or disable it with @RateLimit(). */
exports.DEFAULT_RATE_LIMIT = { limit: 120, windowSec: 60 };
/**
 * Fixed-window limiter in Redis (shared across API instances).
 * Sets X-RateLimit-Limit / X-RateLimit-Remaining, and Retry-After on 429.
 */
let RateLimitGuard = class RateLimitGuard {
    reflector;
    redis;
    constructor(reflector, redis) {
        this.reflector = reflector;
        this.redis = redis;
    }
    async canActivate(ctx) {
        if (ctx.getType() !== 'http')
            return true;
        const opts = this.reflector.getAllAndOverride(decorators_1.RATE_LIMIT, [ctx.getHandler(), ctx.getClass()]);
        if (opts === false)
            return true;
        const { limit, windowSec } = opts ?? exports.DEFAULT_RATE_LIMIT;
        const req = ctx.switchToHttp().getRequest();
        if ((0, client_ip_1.isWebServer)(req))
            return true; // pages it builds for everybody
        const res = ctx.switchToHttp().getResponse();
        const route = `${ctx.getClass().name}.${ctx.getHandler().name}`;
        const who = req.ip ?? req.socket.remoteAddress ?? 'unknown';
        const window = Math.floor(Date.now() / 1000 / windowSec);
        const key = `rl:${route}:${who}:${window}`;
        const count = await this.redis.incr(key);
        if (count === 1)
            await this.redis.expire(key, windowSec + 1);
        res.setHeader('X-RateLimit-Limit', String(limit));
        res.setHeader('X-RateLimit-Remaining', String(Math.max(0, limit - count)));
        if (count > limit) {
            const retryAfter = windowSec - (Math.floor(Date.now() / 1000) % windowSec);
            res.setHeader('Retry-After', String(retryAfter));
            throw new common_1.HttpException({ message: 'Too many requests. Please slow down.' }, common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        return true;
    }
};
exports.RateLimitGuard = RateLimitGuard;
exports.RateLimitGuard = RateLimitGuard = __decorate([
    (0, common_1.Injectable)(),
    __param(1, (0, common_1.Inject)(redis_module_1.REDIS)),
    __metadata("design:paramtypes", [core_1.Reflector, Function])
], RateLimitGuard);
//# sourceMappingURL=rate-limit.guard.js.map