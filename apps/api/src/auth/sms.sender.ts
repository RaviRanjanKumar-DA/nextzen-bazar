import { Injectable, Logger } from '@nestjs/common';
import type { Env } from '../config/env';

export const SMS_SENDER = Symbol('SMS_SENDER');

/** WhatsApp arrives in Step 27; until then such a request is sent as an SMS. */
export interface SmsSender {
  sendOtp(phone: string, code: string, channel: 'sms' | 'whatsapp'): Promise<void>;
}

/** Development: logs the code instead of sending it (code is OTP_MOCK_CODE). */
@Injectable()
export class MockSmsSender implements SmsSender {
  private readonly log = new Logger('MockSms');
  /** Last code per phone — lets tests read it. */
  readonly sent = new Map<string, string>();

  async sendOtp(phone: string, code: string, channel: 'sms' | 'whatsapp'): Promise<void> {
    this.sent.set(phone, code);
    this.log.log(`[mock ${channel}] OTP for ${phone.slice(0, 5)}*****${phone.slice(-2)}: ${code}`);
  }
}

/** MSG91 "SendOTP". The text is a DLT-approved template there that contains ##OTP##. */
export class Msg91Sender implements SmsSender {
  constructor(
    private readonly authKey: string,
    private readonly templateId: string,
    private readonly ttlSeconds: number,
    private readonly url = 'https://control.msg91.com/api/v5/otp',
  ) {}

  async sendOtp(phone: string, code: string): Promise<void> {
    const q = new URLSearchParams({
      template_id: this.templateId,
      mobile: phone.replace(/\D/g, ''),
      otp: code,
      otp_expiry: String(Math.ceil(this.ttlSeconds / 60)),
    });
    const res = await fetch(`${this.url}?${q}`, {
      method: 'POST',
      headers: { authkey: this.authKey, 'content-type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
    }).catch((e: unknown) => {
      throw new Error(`MSG91 not reached: ${(e as Error).name}`);
    });
    // Errors come with status 200 too.
    const body = (await res.json().catch(() => ({}))) as { type?: string; message?: string };
    if (!res.ok || body.type !== 'success')
      throw new Error(`MSG91 ${res.status}: ${body.message ?? 'no details'}`);
  }
}

export function makeSmsSender(env: Env): SmsSender {
  if (env.SMS_PROVIDER === 'msg91')
    return new Msg91Sender(env.MSG91_AUTH_KEY, env.MSG91_OTP_TEMPLATE_ID, env.OTP_TTL_SECONDS);
  return new MockSmsSender(); // with `none` it is never called
}
