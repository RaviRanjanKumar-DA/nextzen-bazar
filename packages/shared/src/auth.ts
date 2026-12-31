import { z } from 'zod';

/**
 * Normalises an Indian mobile number to E.164 (+91XXXXXXXXXX).
 * Accepts "9876543210", "09876543210", "919876543210", "+91 98765-43210".
 * Returns null if it is not a valid Indian mobile (must start with 6–9).
 */
export function normalizeIndianMobile(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, '').replace(/^\+/, '');
  let local = digits;
  if (/^91\d{10}$/.test(digits)) local = digits.slice(2);
  else if (/^0\d{10}$/.test(digits)) local = digits.slice(1);
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}

export const phoneSchema = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const p = normalizeIndianMobile(v);
    if (!p) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid 10-digit Indian mobile number',
      });
      return z.NEVER;
    }
    return p;
  });

export const otpRequestSchema = z.object({
  phone: phoneSchema,
  locale: z.enum(['hi', 'en']).optional(), // of the message with the code
});

export const otpVerifySchema = z.object({
  phone: phoneSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/, 'Enter the code you received'),
});

export const googleLoginSchema = z.object({
  idToken: z.string().min(10),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20),
});

export type OtpRequest = z.infer<typeof otpRequestSchema>;
export type OtpVerify = z.infer<typeof otpVerifySchema>;

export interface AuthTokens {
  accessToken: string;
  accessTokenExpiresIn: number; // seconds
  refreshToken: string;
  refreshTokenExpiresAt: string; // ISO
}

export interface AuthUser {
  id: string;
  phone: string | null;
  email: string | null;
  name: string | null;
  locale: 'hi' | 'en';
  roles: string[];
  twoFactorEnabled: boolean;
  hasPassword: boolean;
  whatsappAlerts: boolean;
}

export interface AuthResult extends AuthTokens {
  user: AuthUser;
  isNewUser: boolean;
}

/** Returned instead of tokens when the account has 2-step verification on. */
export interface TwoFactorChallenge {
  twoFactorRequired: true;
  challengeToken: string;
  expiresInSec: number;
}

export type LoginResult = AuthResult | TwoFactorChallenge;

export function isTwoFactorChallenge(r: LoginResult): r is TwoFactorChallenge {
  return 'twoFactorRequired' in r && r.twoFactorRequired === true;
}

/** A 6-digit authenticator code, or a recovery code like "AB12-CD34". */
export const twoFactorCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^(\d{6}|[A-Z0-9]{4}-?[A-Z0-9]{4})$/, 'Enter the 6-digit code from your app'),
});

export const twoFactorVerifySchema = twoFactorCodeSchema.extend({
  challengeToken: z.string().min(20).max(200),
});

export interface TwoFactorSetup {
  secret: string; // base32, for typing in by hand
  otpauthUrl: string; // for the QR code
  expiresInSec: number;
}

export const profileUpdateSchema = z
  .object({
    name: z.string().trim().min(2, 'Name is too short').max(120).optional(),
    email: z
      .union([z.literal(''), z.string().trim().toLowerCase().email('Enter a valid email')])
      .optional(),
    locale: z.enum(['hi', 'en']).optional(),
    whatsappAlerts: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Nothing to update');

export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;

export const logoutAllSchema = z.object({ keepCurrent: z.boolean().default(true) });

/** One logged-in device/browser (a refresh-token family). */
export interface SessionInfo {
  id: string;
  userAgent: string | null;
  ip: string | null;
  signedInAt: string;
  lastActiveAt: string;
  current: boolean;
}

/** "Chrome on Windows" style label from a user agent. */
export function deviceName(ua?: string | null): string {
  if (!ua) return 'an unknown device';
  const os = /Android/i.test(ua)
    ? 'Android'
    : /iPhone|iPad|iOS/i.test(ua)
      ? 'iPhone'
      : /Windows/i.test(ua)
        ? 'Windows'
        : /Mac OS/i.test(ua)
          ? 'Mac'
          : /Linux/i.test(ua)
            ? 'Linux'
            : null;
  const app = /Expo|okhttp|CFNetwork|Dart/i.test(ua)
    ? 'NextZen app'
    : /Edg\//.test(ua)
      ? 'Edge'
      : /Chrome\//.test(ua)
        ? 'Chrome'
        : /Firefox\//.test(ua)
          ? 'Firefox'
          : /Safari\//.test(ua)
            ? 'Safari'
            : null;
  if (app && os) return `${app} on ${os}`;
  return app ?? os ?? 'an unknown device';
}

/** Staff login with mobile number + password (customers use the OTP code). */
export const passwordLoginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, 'Enter your password').max(128),
});
export type PasswordLogin = z.infer<typeof passwordLoginSchema>;

export const passwordChangeSchema = z.object({
  currentPassword: z.string().max(128).optional(),
  newPassword: z
    .string()
    .min(8, 'Use at least 8 characters')
    .max(128)
    .refine((v) => !/^(.)\1+$/.test(v) && !/^(0123456789|12345678|87654321)/.test(v), {
      message: 'This password is too easy to guess',
    }),
});
export type PasswordChange = z.infer<typeof passwordChangeSchema>;
