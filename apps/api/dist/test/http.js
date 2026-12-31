"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.client = client;
const strict_1 = __importDefault(require("node:assert/strict"));
const shared_1 = require("@nextzen/shared");
const redis_module_1 = require("../redis/redis.module");
/** Small HTTP client for e2e tests against a running test app. */
function client(app, base) {
    async function call(method, path, opts = {}) {
        const res = await fetch(`${base}/v1${path}`, {
            method,
            headers: {
                ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
                ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
                ...opts.headers,
            },
            body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        });
        const text = await res.text();
        return {
            status: res.status,
            headers: res.headers,
            body: (text ? JSON.parse(text) : {}),
        };
    }
    /** Clears OTP cooldowns and rate-limit counters (tests share one IP). */
    async function clearLimits(phone) {
        const redis = app.get(redis_module_1.REDIS);
        const keys = [...(await redis.keys('otp:rl:*')), ...(await redis.keys('rl:*'))];
        if (phone)
            keys.push(`otp:cooldown:${(0, shared_1.normalizeIndianMobile)(phone) ?? phone}`);
        if (keys.length)
            await redis.del(...keys);
    }
    async function login(phone) {
        await clearLimits(phone);
        const r1 = await call('POST', '/auth/otp/request', { body: { phone } });
        strict_1.default.equal(r1.status, 200, JSON.stringify(r1.body));
        const r2 = await call('POST', '/auth/otp/verify', { body: { phone, code: '123456' } });
        strict_1.default.equal(r2.status, 200, JSON.stringify(r2.body));
        return r2.body;
    }
    return {
        get: (path, token) => call('GET', path, { token }),
        post: (path, body, token, headers) => call('POST', path, { body, token, headers }),
        del: (path, token) => call('DELETE', path, { token }),
        put: (path, body, token) => call('PUT', path, { body, token }),
        patch: (path, body, token) => call('PATCH', path, { body, token }),
        login,
        clearLimits,
    };
}
//# sourceMappingURL=http.js.map