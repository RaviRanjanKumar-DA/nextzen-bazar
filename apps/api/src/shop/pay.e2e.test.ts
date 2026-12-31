import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { after, before, beforeEach, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import type {
  AddressView,
  AdminCategory,
  AdminRefund,
  CartQuote,
  OrderView,
  Paged,
  PartnerAccount,
  PaymentConfirm,
  PaymentStart,
  ReturnJob,
  VendorProduct,
  VendorView,
} from '@nextzen/shared';
import { type MockProvider, PAYMENT_PROVIDER, RefusedError } from '../payments/provider';
import { RefundsService } from '../payments/refunds.service';
import { PrismaService } from '../prisma/prisma.service';
import { client } from '../test/http';
import { CheckoutPaymentsService } from './checkout-payments.service';

// Paying online, through the real API with the pretend payment company.
let app: INestApplication;
let api: ReturnType<typeof client>;
let url: string;
let prisma: PrismaService;
let company: MockProvider;
let payments: CheckoutPaymentsService;
let owner: string;
let cust: string;
let other: string;
let addressId: string;
const seller: string[] = [];
const product: VendorProduct[] = []; // ₹200 and ₹300, in two shops
const MIN = 60_000;

const as = <T>(r: { status: number; body: unknown }, status = 200): T => {
  assert.equal(r.status, status, JSON.stringify(r.body));
  return r.body as T;
};
const variant = (p: number) => product[p]!.variants[0]!.id;
const stock = async (p: number) =>
  (await prisma.productVariant.findUniqueOrThrow({ where: { id: variant(p) } })).stock;
const order = async (id: string, token = cust) =>
  as<OrderView>(await api.get(`/orders/${id}`, token));
const paymentOf = async (id: string) => {
  const { checkoutId } = await prisma.order.findUniqueOrThrow({ where: { id } });
  return prisma.payment.findUniqueOrThrow({ where: { checkoutId } });
};
/** One of each product; ₹230 + ₹330 with delivery. */
async function buy(...ps: number[]): Promise<OrderView[]> {
  const items = ps.map((p) => ({ variantId: variant(p), qty: 1 }));
  const q = as<CartQuote>(await api.post('/cart/quote?city=bettiah', { items }, cust));
  const body = {
    checkoutId: randomUUID(),
    addressId,
    items,
    paymentMethod: 'online',
    expectedTotalPaise: q.totalPaise,
  };
  return as(await api.post('/orders', body, cust), 201);
}
const start = async (id: string) => as<PaymentStart>(await api.post(`/orders/${id}/pay`, {}, cust));
async function pay(id: string): Promise<OrderView> {
  await start(id);
  const proof = as<PaymentConfirm>(await api.post(`/orders/${id}/pay/mock`, {}, cust));
  return as(await api.post(`/orders/${id}/pay/confirm`, proof, cust));
}
const status = (o: OrderView, s: number, body: object) =>
  api.post(`/vendor/orders/${o.id}/status`, body, seller[s]);
const refunds = async (group = 'open') =>
  as<Paged<AdminRefund>>(await api.get(`/admin/payments/refunds?group=${group}`, owner));
/** Refunds are sent in the background right after the answer. */
async function refundOf(id: string, want: string) {
  for (let i = 0; ; i++) {
    const [r] = await prisma.refund.findMany({ where: { orderId: id } });
    if (r?.status === want && (want === 'done' || r.attempts)) return r;
    assert.ok(i < 100, `refund is ${r?.status}, not ${want}`);
    await new Promise((f) => setTimeout(f, 20));
  }
}

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  url = await app.getUrl();
  api = client(app, url);
  prisma = app.get(PrismaService);
  company = app.get<MockProvider>(PAYMENT_PROVIDER);
  payments = app.get(CheckoutPaymentsService);
  const login = async (phone: string) => (await api.login(phone)).accessToken;
  owner = await login(TEST_ADMIN_PHONE);
  cust = await login('9876500033');
  other = await login('9876500034');
  const a = {
    name: 'Sita Devi',
    phone: '9876500033',
    line1: 'Ward 5, Naya Bazar',
    city: 'bettiah',
    pincode: '845438',
  };
  addressId = as<AddressView>(await api.post('/addresses', a, cust), 201).id;
  const cats = as<AdminCategory[]>(await api.get('/admin/shop/categories', owner));
  for (const i of [0, 1]) {
    seller[i] = await login(`987650003${i}`);
    const form = {
      shopName: `Shop ${i}`,
      ownerName: 'Raj Kumar',
      phone: `987650003${i}`,
      city: 'bettiah',
      addressLine: 'Lal Bazar, near clock tower',
      pincode: '845438',
    };
    const { vendor } = as<{ vendor: VendorView }>(await api.put('/vendor', form, seller[i]));
    as(await api.post(`/admin/shop/vendors/${vendor.id}/status`, { status: 'approved' }, owner));
    const pricePaise = 20000 + i * 10000;
    const p = {
      name: `Thing ${i}`,
      status: 'active',
      categoryId: cats.find((c) => c.slug === 'fashion')!.id,
      variants: [{ label: 'One', pricePaise, mrpPaise: pricePaise, stock: 50 }],
    };
    product[i] = as(await api.post('/vendor/products', p, seller[i]), 201);
  }
});
beforeEach(() => {
  company.fail = null;
});
after(async () => {
  await app?.close();
});

test('two shops, one payment: shops see the orders only once it is paid', async () => {
  const [a, b] = await buy(0, 1);
  assert.deepEqual(
    [a!.status, b!.status, a!.paymentStatus],
    ['payment_pending', 'payment_pending', 'pending'],
  );
  assert.ok(a!.payBy);
  assert.equal(await stock(0), 49, 'kept for the customer');
  const sees = async () =>
    as<Paged<OrderView>>(await api.get('/vendor/orders?group=all', seller[0])).total;
  assert.equal(await sees(), 0);
  assert.equal((await status(a!, 0, { status: 'accepted' })).status, 409);

  assert.equal((await api.post(`/orders/${a!.id}/pay`, {}, other)).status, 404);
  const [s1, s2] = await Promise.all([start(a!.id), start(b!.id)]);
  assert.equal(s1.providerOrderId, s2.providerOrderId, 'two taps open the same payment');
  assert.equal(s1.amountPaise, a!.totalPaise + b!.totalPaise);

  const proof = as<PaymentConfirm>(await api.post(`/orders/${a!.id}/pay/mock`, {}, cust));
  const forged = { ...proof, signature: '0'.repeat(64) };
  assert.equal((await api.post(`/orders/${a!.id}/pay/confirm`, forged, cust)).status, 400);
  assert.equal((await order(a!.id)).status, 'payment_pending');
  const done = await Promise.all(
    [a, b, a].map((o) => api.post(`/orders/${o!.id}/pay/confirm`, proof, cust)),
  );
  assert.deepEqual(
    done.map((r) => r.status),
    [200, 200, 200],
  );
  for (const o of [a!, b!]) {
    const now = await order(o.id);
    assert.deepEqual([now.status, now.paymentStatus, now.payBy], ['placed', 'paid', null]);
    assert.equal(now.events.filter((e) => e.status === 'placed').length, 1);
  }
  assert.equal(await sees(), 1);
  assert.equal((await api.post(`/orders/${a!.id}/pay`, {}, cust)).status, 409, 'already paid');
});

test('a signed proof without real money changes nothing', async () => {
  const [o] = await buy(0);
  const { providerOrderId } = await start(o!.id);
  const { paymentId, signature } = company.pay(providerOrderId, 100); // ₹1 instead of ₹230
  const now = as<OrderView>(
    await api.post(`/orders/${o!.id}/pay/confirm`, { paymentId, signature }, cust),
  );
  assert.equal(now.status, 'payment_pending');
  as(await api.post(`/orders/${o!.id}/cancel`, { reason: 'Changed my mind' }, cust));
});

test('the webhook alone is enough, needs its signature, and may come twice', async () => {
  const [o] = await buy(0);
  const { providerOrderId, amountPaise } = await start(o!.id);
  const { paymentId } = company.pay(providerOrderId, amountPaise, 'authorized');
  const raw = JSON.stringify({
    event: 'payment.authorized',
    payload: { payment: { entity: { id: paymentId, order_id: providerOrderId } } },
  });
  const send = (sig: string) =>
    fetch(`${url}/v1/payments/webhook`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-razorpay-signature': sig },
      body: raw,
    });
  assert.equal((await send('nonsense')).status, 400);
  assert.equal((await order(o!.id)).status, 'payment_pending');
  const sig = createHmac('sha256', 'mock').update(raw).digest('hex');
  const twice = await Promise.all([send(sig), send(sig)]);
  assert.deepEqual(
    twice.map((r) => r.status),
    [200, 200],
  );
  const now = await order(o!.id);
  assert.deepEqual([now.status, now.paymentStatus], ['placed', 'paid'], 'held money was taken');
});

test('not paid in time: stock returns; money that comes later is sent back', async () => {
  const before = await stock(0);
  const [o] = await buy(0);
  const { providerOrderId, amountPaise } = await start(o!.id);
  const { payBy } = await paymentOf(o!.id);
  await payments.sweep();
  assert.equal((await order(o!.id)).status, 'payment_pending', 'still time');
  company.fail = new Error('down');
  await payments.sweep(new Date(payBy.getTime() + MIN));
  assert.equal((await order(o!.id)).status, 'payment_pending', 'never ended without asking');
  company.fail = null;
  await payments.sweep(new Date(payBy.getTime() + 10 * MIN));
  let now = await order(o!.id);
  assert.deepEqual(
    [now.status, now.statusReason, now.paymentStatus],
    ['cancelled', 'not_paid', 'void'],
  );
  assert.equal(await stock(0), before);
  assert.equal((await api.post(`/orders/${o!.id}/pay`, {}, cust)).status, 409);

  company.pay(providerOrderId, amountPaise);
  await payments.sweep(new Date(payBy.getTime() + 90 * MIN));
  await refundOf(o!.id, 'done');
  now = await order(o!.id);
  assert.deepEqual(
    [now.status, now.paymentStatus, now.refundedPaise],
    ['cancelled', 'refunded', amountPaise],
  );
  assert.equal(await stock(0), before);
});

test('cancel while the money is on its way: both orders end, all of it goes back', async () => {
  const [a, b] = await buy(0, 1);
  const { providerOrderId, amountPaise } = await start(a!.id);
  as(await api.post(`/orders/${a!.id}/cancel`, { reason: 'Changed my mind' }, cust));
  assert.equal((await order(b!.id)).status, 'cancelled');
  assert.equal((await api.post(`/orders/${b!.id}/pay`, {}, cust)).status, 409);
  const proof = company.pay(providerOrderId, amountPaise);
  as(await api.post(`/orders/${b!.id}/pay/confirm`, proof, cust));
  const back = await Promise.all([a, b].map((o) => refundOf(o!.id, 'done')));
  assert.equal(back[0]!.amountPaise + back[1]!.amountPaise, amountPaise);
});

test('shop refuses a paid order: refund retries, fails, staff finish it', async () => {
  const [o] = await buy(0);
  await pay(o!.id);
  company.fail = new Error('timeout');
  as(await status(o!, 0, { status: 'rejected', reason: 'Out of stock' }));
  let r = await refundOf(o!.id, 'pending');
  assert.equal(r.refusals, 0, 'unknown result keeps the same key');
  const done = (id: string, token = owner) =>
    api.post(`/admin/payments/refunds/${id}/done`, { reference: 'UPI 5521' }, token);
  assert.equal((await done(r.id)).status, 409, 'still being tried');

  company.fail = new RefusedError('No balance');
  const service = app.get(RefundsService);
  for (let day = 1; day <= 8; day++) await service.run(new Date(Date.now() + day * 25 * 60 * MIN));
  r = await refundOf(o!.id, 'failed');
  assert.deepEqual([r.attempts, r.refusals, r.error], [8, 7, 'No balance']);
  const open = await refunds();
  assert.deepEqual([open.total, open.items[0]?.orderNumber], [1, o!.number]);
  assert.equal((await api.get('/admin/payments/refunds', cust)).status, 403);
  assert.equal((await done(r.id, seller[0])).status, 403);

  company.fail = null;
  as(await api.post(`/admin/payments/refunds/${r.id}/retry`, {}, owner));
  r = await refundOf(o!.id, 'done');
  assert.equal([...company.refunds.values()].filter((x) => x.id === r.providerRefundId).length, 1);
  // The bank gives it back after all: staff pay by UPI and write it down.
  await service.markFailed(r.providerRefundId!);
  as(await done(r.id));
  assert.equal((await refunds()).total, 0);
  assert.equal((await order(o!.id)).refunds[0]?.status, 'done');
});

test('delivered and returned: the shop’s account is right at every step', async () => {
  const balance = async () =>
    as<PartnerAccount>(await api.get('/vendor/account', seller[1])).balancePaise;
  const [o] = await buy(1); // ₹300 + ₹30
  await pay(o!.id);
  assert.equal(await balance(), 0);
  for (const s of ['accepted', 'packed', 'out_for_delivery'])
    as(await status(o!, 1, { status: s }));
  const { deliveryCode, items } = await order(o!.id);
  as(await status(o!, 1, { status: 'delivered', code: deliveryCode }));
  assert.equal(await balance(), 33000 - 3000, 'we owe the shop the sale minus commission');

  const ask = { reason: 'damaged', items: [{ itemId: items[0]!.id, qty: 1 }] };
  const [ret] = as<OrderView>(await api.post(`/orders/${o!.id}/returns`, ask, cust)).returns;
  const to = `/vendor/returns/${ret!.id}/status`;
  const job = as<ReturnJob>(await api.post(to, { status: 'approved' }, seller[1]));
  assert.equal(job.paidOnline, true);
  const code = (await order(o!.id)).returns[0]!.returnCode;
  as(await api.post(to, { status: 'completed', code, restock: true }, seller[1]));
  const r = await refundOf(o!.id, 'done');
  assert.deepEqual([r.amountPaise, r.returnId, await balance()], [33000, ret!.id, 0]);
});

test('online payment can be switched off by staff', async () => {
  const s = as<Record<string, unknown>>(await api.get('/admin/shop/settings', owner));
  as(await api.put('/admin/shop/settings', { ...s, onlineEnabled: false }, owner));
  const items = [{ variantId: variant(0), qty: 1 }];
  const q = as<CartQuote>(await api.post('/cart/quote?city=bettiah', { items }, cust));
  assert.equal(q.online.allowed, false);
  const body = {
    checkoutId: randomUUID(),
    addressId,
    items,
    paymentMethod: 'online',
    expectedTotalPaise: q.totalPaise,
  };
  assert.equal((await api.post('/orders', body, cust)).status, 400);
  assert.deepEqual(as(await api.get('/admin/payments/setup', owner)), {
    mode: 'mock',
    webhook: true,
  });
});
