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
exports.OtpService = void 0;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const env_1 = require("../config/env");
const redis_module_1 = require("../redis/redis.module");
const whatsapp_service_1 = require("../whatsapp/whatsapp.service");
const sms_sender_1 = require("./sms.sender");
const MAX_SENDS_PER_PHONE = 3; // per 10 minutes
const MAX_SENDS_PER_IP = 10; // per hour
const MAX_ATTEMPTS = 5; // wrong codes before the OTP is burned
const RESEND_COOLDOWN_SEC = 30;
/**
 * Phone OTPs stored in Redis as an HMAC (never the plain code), with expiry,
 * attempt limit, resend cooldown and per-phone / per-IP send limits.
 */
let OtpService = class OtpService {
    env;
    redis;
    sms;
    whatsapp;
    log = new common_1.Logger('Otp');
    constructor(env, redis, sms, whatsapp) {
        this.env = env;
        this.redis = redis;
        this.sms = sms;
        this.whatsapp = whatsapp;
    }
    /** WhatsApp as soon as it is connected in the admin area, else SMS if that is set up. */
    async via() {
        if (this.env.SMS_PROVIDER === 'mock')
            return 'test';
        if (await this.whatsapp.codesReady())
            return 'whatsapp';
        return this.env.SMS_PROVIDER === 'none' ? 'none' : 'sms';
    }
    async request(phone, ip, locale = 'hi') {
        const via = await this.via();
        if (via === 'none')
            throw new common_1.ServiceUnavailableException('Login by code is not available yet');
        if (await this.redis.exists(`otp:cooldown:${phone}`)) {
            throw new common_1.HttpException({ message: 'Please wait a few seconds before requesting another code' }, common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        await this.limit(`otp:rl:phone:${phone}`, MAX_SENDS_PER_PHONE, 600, 'Too many codes requested for this number. Try again in 10 minutes.');
        await this.limit(`otp:rl:ip:${ip}`, MAX_SENDS_PER_IP, 3600, 'Too many codes requested. Try again later.');
        const code = via === 'test'
            ? this.env.OTP_MOCK_CODE
            : String((0, node_crypto_1.randomInt)(0, 10 ** this.env.OTP_LENGTH)).padStart(this.env.OTP_LENGTH, '0');
        await this.redis
            .multi()
            .set(`otp:code:${phone}`, this.hash(phone, code), 'EX', this.env.OTP_TTL_SECONDS)
            .del(`otp:attempts:${phone}`)
            .set(`otp:cooldown:${phone}`, '1', 'EX', RESEND_COOLDOWN_SEC)
            .exec();
        try {
            if (via === 'whatsapp')
                await this.whatsapp.sendCode(phone, code, locale);
            else
                await this.sms.sendOtp(phone, code);
        }
        catch (e) {
            this.log.error(e.message);
            await this.redis.del(`otp:cooldown:${phone}`); // they may try again at once
            throw new common_1.BadGatewayException('We could not send the code. Please try again.');
        }
        return { via, expiresInSec: this.env.OTP_TTL_SECONDS, resendInSec: RESEND_COOLDOWN_SEC };
    }
    /** Throws 401 on a wrong/expired code; burns the code after MAX_ATTEMPTS wrong tries or on success. */
    async verify(phone, code) {
        const stored = await this.redis.get(`otp:code:${phone}`);
        if (!stored)
            throw new common_1.UnauthorizedException('Code expired or not requested. Please request a new code.');
        const attempts = await this.redis.incr(`otp:attempts:${phone}`);
        await this.redis.expire(`otp:attempts:${phone}`, this.env.OTP_TTL_SECONDS);
        if (attempts > MAX_ATTEMPTS) {
            await this.redis.del(`otp:code:${phone}`);
            throw new common_1.HttpException({ message: 'Too many wrong attempts. Please request a new code.' }, common_1.HttpStatus.TOO_MANY_REQUESTS);
        }
        const a = Buffer.from(stored, 'hex');
        const b = Buffer.from(this.hash(phone, code), 'hex');
        if (a.length !== b.length || !(0, node_crypto_1.timingSafeEqual)(a, b)) {
            throw new common_1.UnauthorizedException(`Wrong code. ${MAX_ATTEMPTS - attempts} attempt(s) left.`);
        }
        await this.redis.del(`otp:code:${phone}`, `otp:attempts:${phone}`);
    }
    hash(phone, code) {
        return (0, node_crypto_1.createHmac)('sha256', this.env.JWT_REFRESH_SECRET)
            .update(`${phone}:${code}`)
            .digest('hex');
    }
    async limit(key, max, windowSec, message) {
        const n = await this.redis.incr(key);
        if (n === 1)
            await this.redis.expire(key, windowSec);
        if (n > max)
            throw new common_1.HttpException({ message }, common_1.HttpStatus.TOO_MANY_REQUESTS);
    }
};
exports.OtpService = OtpService;
exports.OtpService = OtpService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, common_1.Inject)(env_1.ENV)),
    __param(1, (0, common_1.Inject)(redis_module_1.REDIS)),
    __param(2, (0, common_1.Inject)(sms_sender_1.SMS_SENDER)),
    __metadata("design:paramtypes", [Object, Function, Object, whatsapp_service_1.WhatsappService])
], OtpService);
//# sourceMappingURL=otp.service.js.map