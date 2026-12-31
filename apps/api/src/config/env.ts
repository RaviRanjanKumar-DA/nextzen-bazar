import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

/** The local-dev key from .env.example — refused in production. */
const DEV_ENCRYPTION_KEY = 'bG9jYWxfZGV2X29ubHlfMzJfYnl0ZV9rZXlfMTIzNDU=';

/** Load the monorepo-root .env once (real environment variables always win). */
function loadRootEnv(): void {
  const file = resolve(__dirname, '../../../../.env');
  if (existsSync(file)) process.loadEnvFile(file);
}

/** "15m" | "30d" | "3600s" | "12h" → seconds */
export function durationToSeconds(v: string): number {
  const m = /^(\d+)\s*([smhd])$/.exec(v.trim());
  if (!m) throw new Error(`Invalid duration "${v}" (use e.g. 15m, 12h, 30d)`);
  const mult = { s: 1, m: 60, h: 3600, d: 86400 }[m[2] as 's' | 'm' | 'h' | 'd'];
  return Number(m[1]) * mult;
}

const duration = z.string().transform((v, ctx) => {
  try {
    return durationToSeconds(v);
  } catch (e) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: (e as Error).message });
    return z.NEVER;
  }
});

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    API_PORT: z.coerce.number().int().positive().default(4050),
    WEB_URL: z.string().url().default('http://localhost:3050'),
    /**
     * Express 'trust proxy': which hops may set X-Forwarded-For (web server, load balancer).
     * A number means that many hops, e.g. 1 when requests come over a socket (cPanel).
     */
    TRUST_PROXY: z
      .string()
      .default('loopback')
      .transform((v) => (/^\d+$/.test(v) ? Number(v) : v)),
    /** Shared with the website's server, so its calls count as the visitor's own (see client-ip.ts). */
    WEB_PROXY_SECRET: z.string().default(''),
    /** Extra browser origins allowed by CORS, comma-separated (e.g. the Expo web preview). Native apps need none. */
    CORS_EXTRA_ORIGINS: z.string().default(''),
    DATABASE_URL: z.string().startsWith('postgresql://'),
    /** redis://… or `postgres`: keep login codes, limits and caches in the database (no Redis). */
    REDIS_URL: z.string().regex(/^(redis:\/\/.+|postgres)$/, 'redis://… or postgres'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

    // Auth
    JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
    JWT_REFRESH_SECRET: z.string().min(32, 'must be at least 32 characters'),
    JWT_ACCESS_TTL: duration.default('15m'),
    JWT_REFRESH_TTL: duration.default('30d'),
    OTP_LENGTH: z.coerce.number().int().min(4).max(8).default(6),
    OTP_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(300),
    OTP_MOCK_CODE: z
      .string()
      .regex(/^\d{4,8}$/)
      .default('123456'),
    /** none = no login by code yet; staff can still use their password. */
    SMS_PROVIDER: z.enum(['mock', 'msg91', 'none']).default('mock'),
    MSG91_AUTH_KEY: z.string().default(''),
    MSG91_OTP_TEMPLATE_ID: z.string().default(''),
    GOOGLE_CLIENT_ID: z.string().optional().default(''),
    /** 32 random bytes, base64 — encrypts integration secrets (AI keys etc.). `openssl rand -base64 32` */
    ENCRYPTION_KEY: z
      .string()
      .refine((v) => Buffer.from(v, 'base64').length === 32, 'must be 32 bytes, base64-encoded'),

    /** Online payment. `mock` = pretend payments, only outside production. */
    PAYMENT_PROVIDER: z.enum(['mock', 'razorpay']).default('mock'),
    RAZORPAY_KEY_ID: z.string().default(''),
    RAZORPAY_KEY_SECRET: z.string().default(''),
    RAZORPAY_WEBHOOK_SECRET: z.string().default(''),

    /** Uploaded photos: this machine's disk, or any S3-compatible storage. */
    STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
    UPLOAD_DIR: z.string().default(''), // local only; empty = <repo>/uploads
    S3_ENDPOINT: z.string().default(''),
    S3_REGION: z.string().default('auto'),
    S3_ACCESS_KEY: z.string().default(''),
    S3_SECRET_KEY: z.string().default(''),
    S3_BUCKET_PUBLIC: z.string().default(''),
  })
  .superRefine((e, ctx) => {
    if (e.STORAGE_PROVIDER === 's3')
      for (const k of [
        'S3_ENDPOINT',
        'S3_ACCESS_KEY',
        'S3_SECRET_KEY',
        'S3_BUCKET_PUBLIC',
      ] as const)
        if (!e[k])
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [k],
            message: 'needed for S3 storage',
          });
    if (e.SMS_PROVIDER === 'msg91')
      for (const k of ['MSG91_AUTH_KEY', 'MSG91_OTP_TEMPLATE_ID'] as const)
        if (!e[k])
          ctx.addIssue({ code: z.ZodIssueCode.custom, path: [k], message: 'needed for MSG91' });
    if (e.WEB_PROXY_SECRET && e.WEB_PROXY_SECRET.length < 32)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['WEB_PROXY_SECRET'],
        message: 'must be at least 32 characters',
      });
    if (e.PAYMENT_PROVIDER === 'razorpay')
      for (const k of ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'] as const)
        if (!e[k])
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [k],
            message: 'needed for Razorpay',
          });
    if (e.NODE_ENV !== 'production') return;
    for (const k of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
      if (e[k].startsWith('change_me')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [k],
          message: 'set a real secret in production',
        });
      }
    }
    if (e.ENCRYPTION_KEY === DEV_ENCRYPTION_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ENCRYPTION_KEY'],
        message: 'set a real encryption key in production',
      });
    }
    if (e.SMS_PROVIDER === 'mock') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SMS_PROVIDER'],
        message: 'mock SMS is not allowed in production',
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;
export const ENV = Symbol('ENV');

/** Validates env at startup; the API refuses to start with a clear message if anything is wrong. */
export function loadEnv(): Env {
  loadRootEnv();
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    throw new Error(`Invalid environment variables:\n${issues.join('\n')}`);
  }
  return parsed.data;
}
