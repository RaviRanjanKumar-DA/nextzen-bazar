import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import {
  BadGatewayException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { LoginBy } from '@nextzen/shared';
import type Redis from 'ioredis';
import { ENV, type Env } from '../config/env';
import { REDIS } from '../redis/redis.module';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { SMS_SENDER, type SmsSender } from './sms.sender';

const MAX_SENDS_PER_PHONE = 3; // per 10 minutes
const MAX_SENDS_PER_IP = 10; // per hour
const MAX_ATTEMPTS = 5; // wrong codes before the OTP is burned
const RESEND_COOLDOWN_SEC = 30;

/**
 * Phone OTPs stored in Redis as an HMAC (never the plain code), with expiry,
 * attempt limit, resend cooldown and per-phone / per-IP send limits.
 */
@Injectable()
export class OtpService {
  private readonly log = new Logger('Otp');

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
    private readonly whatsapp: WhatsappService,
  ) {}

  /** WhatsApp as soon as it is connected in the admin area, else SMS if that is set up. */
  async via(): Promise<LoginBy> {
    if (this.env.SMS_PROVIDER === 'mock') return 'test';
    if (await this.whatsapp.codesReady()) return 'whatsapp';
    return this.env.SMS_PROVIDER === 'none' ? 'none' : 'sms';
  }

  async request(
    phone: string,
    ip: string,
    locale: 'hi' | 'en' = 'hi',
  ): Promise<{ via: LoginBy; expiresInSec: number; resendInSec: number }> {
    const via = await this.via();
    if (via === 'none') throw new ServiceUnavailableException('Login by code is not available yet');
    if (await this.redis.exists(`otp:cooldown:${phone}`)) {
      throw new HttpException(
        { message: 'Please wait a few seconds before requesting another code' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    await this.limit(
      `otp:rl:phone:${phone}`,
      MAX_SENDS_PER_PHONE,
      600,
      'Too many codes requested for this number. Try again in 10 minutes.',
    );
    await this.limit(
      `otp:rl:ip:${ip}`,
      MAX_SENDS_PER_IP,
      3600,
      'Too many codes requested. Try again later.',
    );

    const code =
      via === 'test'
        ? this.env.OTP_MOCK_CODE
        : String(randomInt(0, 10 ** this.env.OTP_LENGTH)).padStart(this.env.OTP_LENGTH, '0');

    await this.redis
      .multi()
      .set(`otp:code:${phone}`, this.hash(phone, code), 'EX', this.env.OTP_TTL_SECONDS)
      .del(`otp:attempts:${phone}`)
      .set(`otp:cooldown:${phone}`, '1', 'EX', RESEND_COOLDOWN_SEC)
      .exec();
    try {
      if (via === 'whatsapp') await this.whatsapp.sendCode(phone, code, locale);
      else await this.sms.sendOtp(phone, code);
    } catch (e) {
      this.log.error((e as Error).message);
      await this.redis.del(`otp:cooldown:${phone}`); // they may try again at once
      throw new BadGatewayException('We could not send the code. Please try again.');
    }
    return { via, expiresInSec: this.env.OTP_TTL_SECONDS, resendInSec: RESEND_COOLDOWN_SEC };
  }

  /** Throws 401 on a wrong/expired code; burns the code after MAX_ATTEMPTS wrong tries or on success. */
  async verify(phone: string, code: string): Promise<void> {
    const stored = await this.redis.get(`otp:code:${phone}`);
    if (!stored)
      throw new UnauthorizedException('Code expired or not requested. Please request a new code.');

    const attempts = await this.redis.incr(`otp:attempts:${phone}`);
    await this.redis.expire(`otp:attempts:${phone}`, this.env.OTP_TTL_SECONDS);
    if (attempts > MAX_ATTEMPTS) {
      await this.redis.del(`otp:code:${phone}`);
      throw new HttpException(
        { message: 'Too many wrong attempts. Please request a new code.' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const a = Buffer.from(stored, 'hex');
    const b = Buffer.from(this.hash(phone, code), 'hex');
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException(`Wrong code. ${MAX_ATTEMPTS - attempts} attempt(s) left.`);
    }
    await this.redis.del(`otp:code:${phone}`, `otp:attempts:${phone}`);
  }

  private hash(phone: string, code: string): string {
    return createHmac('sha256', this.env.JWT_REFRESH_SECRET)
      .update(`${phone}:${code}`)
      .digest('hex');
  }

  private async limit(key: string, max: number, windowSec: number, message: string): Promise<void> {
    const n = await this.redis.incr(key);
    if (n === 1) await this.redis.expire(key, windowSec);
    if (n > max) throw new HttpException({ message }, HttpStatus.TOO_MANY_REQUESTS);
  }
}
