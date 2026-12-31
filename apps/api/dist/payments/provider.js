"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PAYMENT_PROVIDER = exports.MockProvider = exports.RazorpayProvider = exports.RefusedError = void 0;
exports.makeProvider = makeProvider;
const node_crypto_1 = require("node:crypto");
/** The company clearly said no. Any other error means we do not know what happened. */
class RefusedError extends Error {
}
exports.RefusedError = RefusedError;
const sign = (data, secret) => (0, node_crypto_1.createHmac)('sha256', secret).update(data).digest('hex');
const same = (a, b) => a.length === b.length && (0, node_crypto_1.timingSafeEqual)(Buffer.from(a), Buffer.from(b));
/** https://razorpay.com/docs/api/ */
class RazorpayProvider {
    keyId;
    secret;
    webhookSecret;
    base;
    name = 'razorpay';
    mode;
    hasWebhook;
    constructor(keyId, secret, webhookSecret, base = 'https://api.razorpay.com/v1') {
        this.keyId = keyId;
        this.secret = secret;
        this.webhookSecret = webhookSecret;
        this.base = base;
        this.mode = keyId.startsWith('rzp_live_') ? 'live' : 'test';
        this.hasWebhook = !!webhookSecret;
    }
    async call(path, body, headers = {}) {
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
        if (res.ok)
            return (await res.json());
        const err = (await res.json().catch(() => null));
        const text = `Razorpay ${res.status}: ${err?.error?.description ?? 'no details'}`;
        // 409 = the same request is still running; 429 = slow down. Both can be repeated as they are.
        const refused = res.status >= 400 && res.status < 500 && ![408, 409, 429].includes(res.status);
        throw refused ? new RefusedError(text) : new Error(text);
    }
    async createOrder(amountPaise, receipt) {
        const body = { amount: amountPaise, currency: 'INR', receipt };
        return (await this.call('/orders', body)).id;
    }
    async payments(orderId) {
        const { items } = await this.call(`/orders/${encodeURIComponent(orderId)}/payments`);
        return items.map((p) => ({
            id: p.id,
            amountPaise: p.currency === 'INR' ? p.amount : 0,
            // A refunded payment was captured before.
            status: p.status === 'captured' || p.status === 'refunded'
                ? 'captured'
                : p.status === 'authorized'
                    ? 'authorized'
                    : 'other',
        }));
    }
    async capture(p) {
        const body = { amount: p.amountPaise, currency: 'INR' };
        await this.call(`/payments/${encodeURIComponent(p.id)}/capture`, body);
    }
    async refund(paymentId, amountPaise, receipt, key) {
        const { id } = await this.call(`/payments/${encodeURIComponent(paymentId)}/refund`, { amount: amountPaise, speed: 'normal', receipt }, { 'X-Refund-Idempotency': key });
        return id;
    }
    checkoutSignatureOk(orderId, paymentId, signature) {
        return same(sign(`${orderId}|${paymentId}`, this.secret), signature);
    }
    webhookSignatureOk(rawBody, signature) {
        return !!this.webhookSecret && same(sign(rawBody, this.webhookSecret), signature);
    }
}
exports.RazorpayProvider = RazorpayProvider;
/** Pretend payments for development and tests; kept in memory. Never used in production. */
class MockProvider {
    name = 'mock';
    mode = 'mock';
    keyId = 'mock';
    hasWebhook = true;
    paid = new Map();
    refunds = new Map();
    /** For tests: what the next calls should do. */
    fail = null;
    async createOrder() {
        return `order_mock_${(0, node_crypto_1.randomUUID)()}`;
    }
    /** What the payment window does in real life. */
    pay(orderId, amountPaise, status = 'captured') {
        const id = `pay_mock_${(0, node_crypto_1.randomUUID)()}`;
        this.paid.set(orderId, [...(this.paid.get(orderId) ?? []), { id, amountPaise, status }]);
        return { paymentId: id, signature: sign(`${orderId}|${id}`, 'mock') };
    }
    async payments(orderId) {
        if (this.fail)
            throw this.fail;
        return this.paid.get(orderId) ?? [];
    }
    async capture(p) {
        p.status = 'captured';
    }
    async refund(paymentId, amountPaise, _receipt, key) {
        if (this.fail)
            throw this.fail;
        const old = this.refunds.get(key);
        if (old)
            return old.id;
        const id = `rfnd_mock_${(0, node_crypto_1.randomUUID)()}`;
        this.refunds.set(key, { id, paymentId, amountPaise });
        return id;
    }
    checkoutSignatureOk(orderId, paymentId, signature) {
        return same(sign(`${orderId}|${paymentId}`, 'mock'), signature);
    }
    webhookSignatureOk(rawBody, signature) {
        return same(sign(rawBody, 'mock'), signature);
    }
}
exports.MockProvider = MockProvider;
exports.PAYMENT_PROVIDER = Symbol('PAYMENT_PROVIDER');
/** null = online payment is not set up. */
function makeProvider(env) {
    if (env.PAYMENT_PROVIDER === 'razorpay')
        return new RazorpayProvider(env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET, env.RAZORPAY_WEBHOOK_SECRET);
    return env.NODE_ENV === 'production' ? null : new MockProvider();
}
//# sourceMappingURL=provider.js.map