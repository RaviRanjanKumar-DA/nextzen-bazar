import type { Logger } from '@nestjs/common';
import webpush from 'web-push';

export interface PushTarget {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}
export interface PushMessage {
  id: string;
  title: string;
  path: string;
}
export interface PushKeys {
  publicKey: string;
  privateKey: string;
}
/** `gone`: the browser gave this address up, so forget it. */
export type PushResult = 'sent' | 'gone' | 'failed';
export type PushSender = (
  to: PushTarget,
  m: PushMessage,
  keys: PushKeys,
  subject: string,
) => Promise<PushResult>;

export const PUSH_SENDER = Symbol('PUSH_SENDER');

/** Web Push needs no account: the browser makers deliver it for free. */
export const webPushSender =
  (log: Logger, post: typeof webpush.sendNotification = webpush.sendNotification): PushSender =>
  async (to, m, vapid, subject) => {
    try {
      await post(to, JSON.stringify(m), {
        vapidDetails: { subject, ...vapid },
        TTL: 12 * 3600, // an old "new order" helps nobody
        urgency: 'high',
        timeout: 10_000,
      });
      return 'sent';
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) return 'gone';
      log.warn(`push failed: ${code ?? (e as Error).message}`);
      return 'failed';
    }
  };
