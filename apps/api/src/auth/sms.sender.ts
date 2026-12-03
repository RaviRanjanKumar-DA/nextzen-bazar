import { Injectable, Logger } from '@nestjs/common';

export const SMS_SENDER = Symbol('SMS_SENDER');

/** Adapter interface. Real MSG91/Twilio adapters arrive in Step 26; WhatsApp in Step 27. */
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
