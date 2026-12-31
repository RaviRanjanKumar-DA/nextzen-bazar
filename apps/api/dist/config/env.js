"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ENV = void 0;
exports.durationToSeconds = durationToSeconds;
exports.loadEnv = loadEnv;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const zod_1 = require("zod");
/** The local-dev key from .env.example — refused in production. */
const DEV_ENCRYPTION_KEY = 'bG9jYWxfZGV2X29ubHlfMzJfYnl0ZV9rZXlfMTIzNDU=';
/** Load the monorepo-root .env once (real environment variables always win). */
function loadRootEnv() {
    const file = (0, node_path_1.resolve)(__dirname, '../../../../.env');
    if ((0, node_fs_1.existsSync)(file))
        process.loadEnvFile(file);
}
/** "15m" | "30d" | "3600s" | "12h" → seconds */
function durationToSeconds(v) {
    const m = /^(\d+)\s*([smhd])$/.exec(v.trim());
    if (!m)
        throw new Error(`Invalid duration "${v}" (use e.g. 15m, 12h, 30d)`);
    const mult = { s: 1, m: 60, h: 3600, d: 86400 }[m[2]];
    return Number(m[1]) * mult;
}
const duration = zod_1.z.string().transform((v, ctx) => {
    try {
        return durationToSeconds(v);
    }
    catch (e) {
        ctx.addIssue({ code: zod_1.z.ZodIssueCode.custom, message: e.message });
        return zod_1.z.NEVER;
    }
});
const EnvSchema = zod_1.z
    .object({
    NODE_ENV: zod_1.z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: zod_1.z.coerce.number().int().positive().default(4050),
    WEB_URL: zod_1.z.string().url().default('http://localhost:3050'),
    /**
     * Express 'trust proxy': which hops may set X-Forwarded-For (web server, load balancer).
     * A number means that many hops, e.g. 1 when requests come over a socket (cPanel).
     */
    TRUST_PROXY: zod_1.z
        .string()
        .default('loopback')
        .transform((v) => (/^\d+$/.test(v) ? Number(v) : v)),
    /** Shared with the website's server, so its calls count as the visitor's own (see client-ip.ts). */
    WEB_PROXY_SECRET: zod_1.z.string().default(''),
    /** Extra browser origins allowed by CORS, comma-separated (e.g. the Expo web preview). Native apps need none. */
    CORS_EXTRA_ORIGINS: zod_1.z.string().default(''),
    DATABASE_URL: zod_1.z.string().startsWith('postgresql://'),
    /** redis://… or `postgres`: keep login codes, limits and caches in the database (no Redis). */
    REDIS_URL: zod_1.z.string().regex(/^(redis:\/\/.+|postgres)$/, 'redis://… or postgres'),
    LOG_LEVEL: zod_1.z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
    // Auth
    JWT_ACCESS_SECRET: zod_1.z.string().min(32, 'must be at least 32 characters'),
    JWT_REFRESH_SECRET: zod_1.z.string().min(32, 'must be at least 32 characters'),
    JWT_ACCESS_TTL: duration.default('15m'),
    JWT_REFRESH_TTL: duration.default('30d'),
    OTP_LENGTH: zod_1.z.coerce.number().int().min(4).max(8).default(6),
    OTP_TTL_SECONDS: zod_1.z.coerce.number().int().min(60).max(900).default(300),
    OTP_MOCK_CODE: zod_1.z
        .string()
        .regex(/^\d{4,8}$/)
        .default('123456'),
    /** none = no login by code yet; staff can still use their password. */
    SMS_PROVIDER: zod_1.z.enum(['mock', 'msg91', 'none']).default('mock'),
    MSG91_AUTH_KEY: zod_1.z.string().default(''),
    MSG91_OTP_TEMPLATE_ID: zod_1.z.string().default(''),
    GOOGLE_CLIENT_ID: zod_1.z.string().optional().default(''),
    /** 32 random bytes, base64 — encrypts integration secrets (AI keys etc.). `openssl rand -base64 32` */
    ENCRYPTION_KEY: zod_1.z
        .string()
        .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 bytes, base64-encoded'),
    /** Online payment. `mock` = pretend payments, only outside production. */
    PAYMENT_PROVIDER: zod_1.z.enum(['mock', 'razorpay']).default('mock'),
    RAZORPAY_KEY_ID: zod_1.z.string().default(''),
    RAZORPAY_KEY_SECRET: zod_1.z.string().default(''),
    RAZORPAY_WEBHOOK_SECRET: zod_1.z.string().default(''),
    /** Uploaded photos: this machine's disk, or any S3-compatible storage. */
    STORAGE_PROVIDER: zod_1.z.enum(['local', 's3']).default('local'),
    UPLOAD_DIR: zod_1.z.string().default(''), // local only; empty = <repo>/uploads
    S3_ENDPOINT: zod_1.z.string().default(''),
    S3_REGION: zod_1.z.string().default('auto'),
    S3_ACCESS_KEY: zod_1.z.string().default(''),
    S3_SECRET_KEY: zod_1.z.string().default(''),
    S3_BUCKET_PUBLIC: zod_1.z.string().default(''),
})
    .superRefine((e, ctx) => {
    if (e.STORAGE_PROVIDER === 's3')
        for (const k of [
            'S3_ENDPOINT',
            'S3_ACCESS_KEY',
            'S3_SECRET_KEY',
            'S3_BUCKET_PUBLIC',
        ])
            if (!e[k])
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: [k],
                    message: 'needed for S3 storage',
                });
    if (e.SMS_PROVIDER === 'msg91')
        for (const k of ['MSG91_AUTH_KEY', 'MSG91_OTP_TEMPLATE_ID'])
            if (!e[k])
                ctx.addIssue({ code: zod_1.z.ZodIssueCode.custom, path: [k], message: 'needed for MSG91' });
    if (e.WEB_PROXY_SECRET && e.WEB_PROXY_SECRET.length < 32)
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ['WEB_PROXY_SECRET'],
            message: 'must be at least 32 characters',
        });
    if (e.PAYMENT_PROVIDER === 'razorpay')
        for (const k of ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'])
            if (!e[k])
                ctx.addIssue({
                    code: zod_1.z.ZodIssueCode.custom,
                    path: [k],
                    message: 'needed for Razorpay',
                });
    if (e.NODE_ENV !== 'production')
        return;
    for (const k of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET']) {
        if (e[k].startsWith('change_me')) {
            ctx.addIssue({
                code: zod_1.z.ZodIssueCode.custom,
                path: [k],
                message: 'set a real secret in production',
            });
        }
    }
    if (e.ENCRYPTION_KEY === DEV_ENCRYPTION_KEY) {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ['ENCRYPTION_KEY'],
            message: 'set a real encryption key in production',
        });
    }
    if (e.SMS_PROVIDER === 'mock') {
        ctx.addIssue({
            code: zod_1.z.ZodIssueCode.custom,
            path: ['SMS_PROVIDER'],
            message: 'mock SMS is not allowed in production',
        });
    }
});
exports.ENV = Symbol('ENV');
/** Validates env at startup; the API refuses to start with a clear message if anything is wrong. */
function loadEnv() {
    loadRootEnv();
    const parsed = EnvSchema.safeParse(process.env);
    if (!parsed.success) {
        const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
        throw new Error(`Invalid environment variables:\n${issues.join('\n')}`);
    }
    return parsed.data;
}
//# sourceMappingURL=env.js.map