import { createHmac, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { APP_NAME, type TwoFactorChallenge, type TwoFactorSetup } from '@nextzen/shared';
import type Redis from 'ioredis';
import { AuditService } from '../audit/audit.service';
import { decryptSecret, encryptSecret } from '../common/crypto';
import { ENV, type Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { REDIS } from '../redis/redis.module';
import { newRecoveryCodes, newTotpSecret, normaliseRecovery, otpauthUrl, verifyTotp } from './totp';

const SETUP_TTL = 600;
const CHALLENGE_TTL = 300;
const MAX_TRIES = 5;
const setupKey = (userId: string) => `2fa:setup:${userId}`;
const challengeKey = (hash: string) => `2fa:challenge:${hash}`;

export interface ChallengeData {
  userId: string;
  isNewUser: boolean;
  action: string;
  tries: number;
}

interface TotpUser {
  id: string;
  totpSecretEnc: string | null;
  totpEnabledAt: Date | null;
  totpRecovery: string[];
}

/**
 * 2-step verification with an authenticator app.
 * Login with 2-step on: phone/Google → short-lived challenge → 6-digit code → tokens.
 */
@Injectable()
export class TwoFactorService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(REDIS) private readonly redis: Redis,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async setup(userId: string): Promise<TwoFactorSetup> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.totpEnabledAt) throw new ConflictException('2-step verification is already on');
    const secret = newTotpSecret();
    await this.redis.set(setupKey(userId), this.encrypt(secret), 'EX', SETUP_TTL);
    const account = user.phone ?? user.email ?? user.id.slice(0, 8);
    return { secret, otpauthUrl: otpauthUrl(secret, account, APP_NAME), expiresInSec: SETUP_TTL };
  }

  /** Confirms the app works (first code), turns 2-step on and returns one-time recovery codes. */
  async enable(userId: string, code: string): Promise<{ recoveryCodes: string[] }> {
    const pending = await this.redis.get(setupKey(userId));
    if (!pending) throw new BadRequestException('Setup expired. Please start again.');
    const secret = decryptSecret(pending, this.env.ENCRYPTION_KEY);
    const step = verifyTotp(secret, code);
    if (step === null)
      throw new BadRequestException('Wrong code. Check the time on your phone and try again.');
    await this.redis.set(`2fa:used:${userId}:${step}`, '1', 'EX', 120);
    const recoveryCodes = newRecoveryCodes();
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          totpSecretEnc: this.encrypt(secret),
          totpEnabledAt: new Date(),
          totpRecovery: recoveryCodes.map((c) => this.hashRecovery(c)),
        },
      });
      await this.audit.record(
        { action: 'auth.2fa.enable', entityType: 'user', entityId: userId, actorId: userId },
        tx,
      );
    });
    await this.redis.del(setupKey(userId));
    return { recoveryCodes };
  }

  async disable(userId: string, code: string): Promise<void> {
    const user = await this.load(userId);
    if (!user.totpEnabledAt) return;
    if (!(await this.check(user, code))) throw new BadRequestException('Wrong code');
    await this.clear(userId, 'auth.2fa.disable', userId);
  }

  /** Staff lost their phone: an admin turns 2-step off so they can set it up again. */
  async reset(userId: string, actorId: string): Promise<void> {
    await this.clear(userId, 'auth.2fa.reset', actorId);
  }

  async createChallenge(data: Omit<ChallengeData, 'tries'>): Promise<TwoFactorChallenge> {
    const token = randomBytes(32).toString('base64url');
    const value: ChallengeData = { ...data, tries: 0 };
    await this.redis.set(
      challengeKey(this.hash(token)),
      JSON.stringify(value),
      'EX',
      CHALLENGE_TTL,
    );
    return { twoFactorRequired: true, challengeToken: token, expiresInSec: CHALLENGE_TTL };
  }

  /** Checks the code for a login challenge. Returns the pending login, or throws. */
  async completeChallenge(token: string, code: string): Promise<ChallengeData> {
    const key = challengeKey(this.hash(token));
    const raw = await this.redis.get(key);
    if (!raw) throw new UnauthorizedException('This login has expired. Please log in again.');
    const data = JSON.parse(raw) as ChallengeData;
    const user = await this.load(data.userId);
    if (user.totpEnabledAt && !(await this.check(user, code))) {
      data.tries += 1;
      if (data.tries >= MAX_TRIES) {
        await this.redis.del(key);
        throw new UnauthorizedException('Too many wrong codes. Please log in again.');
      }
      await this.redis.set(key, JSON.stringify(data), 'KEEPTTL');
      throw new UnauthorizedException(`Wrong code. ${MAX_TRIES - data.tries} tries left.`);
    }
    await this.redis.del(key);
    return data;
  }

  /** Accepts a fresh authenticator code (each code only once) or an unused recovery code. */
  private async check(user: TotpUser, code: string): Promise<boolean> {
    if (!user.totpSecretEnc) return false;
    if (/^\d{6}$/.test(code)) {
      const step = verifyTotp(decryptSecret(user.totpSecretEnc, this.env.ENCRYPTION_KEY), code);
      if (step === null) return false;
      const fresh = await this.redis.set(`2fa:used:${user.id}:${step}`, '1', 'EX', 120, 'NX');
      return fresh === 'OK';
    }
    const h = this.hashRecovery(code);
    if (!user.totpRecovery.includes(h)) return false;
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

  private async clear(userId: string, action: string, actorId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { totpSecretEnc: null, totpEnabledAt: null, totpRecovery: [] },
      });
      await this.audit.record({ action, entityType: 'user', entityId: userId, actorId }, tx);
    });
  }

  private load(userId: string): Promise<TotpUser> {
    return this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, totpSecretEnc: true, totpEnabledAt: true, totpRecovery: true },
    });
  }

  private encrypt(s: string) {
    return encryptSecret(s, this.env.ENCRYPTION_KEY);
  }

  private hash(s: string) {
    return createHmac('sha256', this.env.JWT_REFRESH_SECRET).update(s).digest('hex');
  }

  private hashRecovery(code: string) {
    return this.hash(`recovery:${normaliseRecovery(code)}`);
  }
}
