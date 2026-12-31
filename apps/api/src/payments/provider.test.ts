import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { RazorpayProvider, RefusedError } from './provider';

// A small stand-in for Razorpay that records what we send.
let reply: { status: number; body: unknown } = { status: 200, body: {} };
let got: { method?: string; url?: string; headers: IncomingMessage['headers']; body: unknown };
const server = createServer((req, res) => {
  let raw = '';
  req.on('data', (c: Buffer) => (raw += c.toString()));
  req.on('end', () => {
    const body: unknown = raw ? JSON.parse(raw) : null;
    got = { method: req.method, url: req.url, headers: req.headers, body };
    res.writeHead(reply.status, { 'content-type': 'application/json' });
    res.end(JSON.stringify(reply.body));
  });
});
let p: RazorpayProvider;
before(async () => {
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const { port } = server.address() as AddressInfo;
  p = new RazorpayProvider('rzp_test_abc', 'secret', 'hook', `http://127.0.0.1:${port}`);
});
after(() => server.close());

test('razorpay: order, payments, capture and refund requests', async () => {
  reply = { status: 200, body: { id: 'order_1' } };
  assert.equal(await p.createOrder(49900, 'r1'), 'order_1');
  assert.deepEqual([got.method, got.url], ['POST', '/orders']);
  assert.deepEqual(got.body, { amount: 49900, currency: 'INR', receipt: 'r1' });
  assert.equal(got.headers.authorization, `Basic ${btoa('rzp_test_abc:secret')}`);

  const pay = (id: string, status: string, currency = 'INR') => ({
    id,
    status,
    amount: 49900,
    currency,
  });
  reply.body = {
    items: [pay('a', 'failed'), pay('b', 'authorized'), pay('c', 'captured', 'USD')],
  };
  assert.deepEqual(await p.payments('order_1'), [
    { id: 'a', status: 'other', amountPaise: 49900 },
    { id: 'b', status: 'authorized', amountPaise: 49900 },
    { id: 'c', status: 'captured', amountPaise: 0 },
  ]);
  assert.equal(got.url, '/orders/order_1/payments');

  reply.body = { id: 'rfnd_1' };
  assert.equal(await p.refund('pay_1', 100, 'r2', 'key-1234567'), 'rfnd_1');
  assert.equal(got.url, '/payments/pay_1/refund');
  assert.equal(got.headers['x-refund-idempotency'], 'key-1234567');
});

test('razorpay: a clear no is told apart from an unknown result', async () => {
  reply = { status: 400, body: { error: { description: 'Not enough balance' } } };
  await assert.rejects(p.refund('pay_1', 100, 'r', 'key-1234567'), (e) => {
    return e instanceof RefusedError && /Not enough balance/.test(e.message);
  });
  for (const status of [409, 429, 502]) {
    reply = { status, body: {} };
    await assert.rejects(
      p.refund('pay_1', 100, 'r', 'key-1234567'),
      (e) => !(e instanceof RefusedError),
    );
  }
});

test('razorpay: signatures', () => {
  const mac = (s: string, k: string) => createHmac('sha256', k).update(s).digest('hex');
  assert.ok(p.checkoutSignatureOk('o', 'p', mac('o|p', 'secret')));
  assert.ok(!p.checkoutSignatureOk('o', 'q', mac('o|p', 'secret')));
  assert.ok(!p.checkoutSignatureOk('o', 'p', ''));
  assert.ok(p.webhookSignatureOk(Buffer.from('{}'), mac('{}', 'hook')));
  assert.ok(
    !new RazorpayProvider('k', 's', '').webhookSignatureOk(Buffer.from('{}'), mac('{}', '')),
  );
});
