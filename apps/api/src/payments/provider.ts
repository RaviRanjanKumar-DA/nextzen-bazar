import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Env } from '../config/env';

/** One attempt to pay, as the payment company reports it. */
export interface ProviderPayment {
  id: string;
  status: 'authorized' | 'captured' | 'other';
  amountPaise: number;
}
/** The company clearly said no. Any other error means we do not know what happened. */
export class RefusedError extends Error {}

export interface PaymentProvider {
  readonly name: 'razorpay' | 'mock';
  readonly mode: 'mock' | 'test' | 'live';
  readonly keyId: string;
  readonly hasWebhook: boolean;
  createOrder(amountPaise: number, receipt: string): Promise<string>;
  payments(orderId: string): Promise<ProviderPayment[]>;
  capture(p: ProviderPayment): Promise<void>;
  /** Same `key` again never refunds twice. Returns the company's refund id. */
  refund(paymentId: string, amountPaise: number, receipt: string, key: string): Promise<string>;
  checkoutSignatureOk(orderId: string, paymentId: string, signature: string): boolean;
  webhookSignatureOk(rawBody: Buffer, signature: string): boolean;
}

const sign = (data: string | Buffer, secret: string) =>
  createHmac('sha256', secret).update(data).digest('hex');
const same = (a: string, b: string) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** https://razorpay.com/docs/api/ */
export class RazorpayProvider implements PaymentProvider {
  readonly name = 'razorpay';
  readonly mode: 'test' | 'live';
  readonly hasWebhook: boolean;

  constructor(
    readonly keyId: string,
    private readonly secret: string,
    private readonly webhookSecret: string,
    private readonly base = 'https://api.razorpay.com/v1',
  ) {
    this.mode = keyId.startsWith('rzp_live_') ? 'live' : 'test';
    this.hasWebhook = !!webhookSecret;
  }

  private async call<T>(path: string, body?: object, headers: Record<string, string> = {}) {
    const res = await fetch(`${this.base}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        authorization: `Basic ${Buffer.from(`${this.keyId}:${this.secret}`).toString('base64')}`,
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...headers,
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return (await res.json()) as T;
    const err = (await res.json().catch(() => null)) as { error?: { description?: string } } | null;
    const text = `Razorpay ${res.status}: ${err?.error?.description ?? 'no details'}`;
    // 409 = the same request is still running; 429 = slow down. Both can be repeated as they are.
    const refused = res.status >= 400 && res.status < 500 && ![408, 409, 429].includes(res.status);
    throw refused ? new RefusedError(text) : new Error(text);
  }

  async createOrder(amountPaise: number, receipt: string): Promise<string> {
    const body = { amount: amountPaise, currency: 'INR', receipt };
    return (await this.call<{ id: string }>('/orders', body)).id;
  }

  async payments(orderId: string): Promise<ProviderPayment[]> {
    const { items } = await this.call<{
      items: { id: string; status: string; amount: number; currency: string }[];
    }>(`/orders/${encodeURIComponent(orderId)}/payments`);
    return items.map((p) => ({
      id: p.id,
      amountPaise: p.currency === 'INR' ? p.amount : 0,
      // A refunded payment was captured before.
      status:
        p.status === 'captured' || p.status === 'refunded'
          ? 'captured'
          : p.status === 'authorized'
            ? 'authorized'
            : 'other',
    }));
  }

  async capture(p: ProviderPayment): Promise<void> {
    const body = { amount: p.amountPaise, currency: 'INR' };
    await this.call(`/payments/${encodeURIComponent(p.id)}/capture`, body);
  }

  async refund(paymentId: string, amountPaise: number, receipt: string, key: string) {
    const { id } = await this.call<{ id: string }>(
      `/payments/${encodeURIComponent(paymentId)}/refund`,
      { amount: amountPaise, speed: 'normal', receipt },
      { 'X-Refund-Idempotency': key },
    );
    return id;
  }

  checkoutSignatureOk(orderId: string, paymentId: string, signature: string): boolean {
    return same(sign(`${orderId}|${paymentId}`, this.secret), signature);
  }

  webhookSignatureOk(rawBody: Buffer, signature: string): boolean {
    return !!this.webhookSecret && same(sign(rawBody, this.webhookSecret), signature);
  }
}

/** Pretend payments for development and tests; kept in memory. Never used in production. */
export class MockProvider implements PaymentProvider {
  readonly name = 'mock';
  readonly mode = 'mock';
  readonly keyId = 'mock';
  readonly hasWebhook = true;
  readonly paid = new Map<string, ProviderPayment[]>();
  readonly refunds = new Map<string, { id: string; paymentId: string; amountPaise: number }>();
  /** For tests: what the next calls should do. */
  fail: Error | null = null;

  async createOrder(): Promise<string> {
    return `order_mock_${randomUUID()}`;
  }

  /** What the payment window does in real life. */
  pay(orderId: string, amountPaise: number, status: ProviderPayment['status'] = 'captured') {
    const id = `pay_mock_${randomUUID()}`;
    this.paid.set(orderId, [...(this.paid.get(orderId) ?? []), { id, amountPaise, status }]);
    return { paymentId: id, signature: sign(`${orderId}|${id}`, 'mock') };
  }

  async payments(orderId: string): Promise<ProviderPayment[]> {
    if (this.fail) throw this.fail;
    return this.paid.get(orderId) ?? [];
  }

  async capture(p: ProviderPayment): Promise<void> {
    p.status = 'captured';
  }

  async refund(paymentId: string, amountPaise: number, _receipt: string, key: string) {
    if (this.fail) throw this.fail;
    const old = this.refunds.get(key);
    if (old) return old.id;
    const id = `rfnd_mock_${randomUUID()}`;
    this.refunds.set(key, { id, paymentId, amountPaise });
    return id;
  }

  checkoutSignatureOk(orderId: string, paymentId: string, signature: string): boolean {
    return same(sign(`${orderId}|${paymentId}`, 'mock'), signature);
  }

  webhookSignatureOk(rawBody: Buffer, signature: string): boolean {
    return same(sign(rawBody, 'mock'), signature);
  }
}

export const PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');

/** null = online payment is not set up. */
export function makeProvider(env: Env): PaymentProvider | null {
  if (env.PAYMENT_PROVIDER === 'razorpay')
    return new RazorpayProvider(
      env.RAZORPAY_KEY_ID,
      env.RAZORPAY_KEY_SECRET,
      env.RAZORPAY_WEBHOOK_SECRET,
    );
  return env.NODE_ENV === 'production' ? null : new MockProvider();
}
