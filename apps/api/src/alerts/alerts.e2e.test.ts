import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { createECDH, randomBytes, randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import { Logger, type INestApplication } from '@nestjs/common';
import type {
  AddressView,
  AdminCategory,
  AlertView,
  AuthResult,
  BookingView,
  OrderView,
  Paged,
  ProviderView,
  ServiceCategoryCard,
  ServiceCategoryView,
  ServiceSlot,
  VendorProduct,
  VendorView,
} from '@nextzen/shared';
import webpush from 'web-push';
import { PrismaService } from '../prisma/prisma.service';
import { client } from '../test/http';
import { AlertsService } from './alerts.service';
import { webPushSender, type PushResult, type PushSender } from './push';

let app: INestApplication;
let api: ReturnType<typeof client>;
let prisma: PrismaService;
let alerts: AlertsService;
let owner: string;
let shop: AuthResult;
let cust: AuthResult;
let ram: string;
let shyam: string;
let home: AddressView;
let product: VendorProduct;
const pushed: { endpoint: string; title: string; path: string }[] = [];
let answer: PushResult = 'sent';

const as = <T>(r: { status: number; body: unknown }, status = 200): T => {
  assert.equal(r.status, status, JSON.stringify(r.body));
  return r.body as T;
};
const list = async (token: string) => as<Paged<AlertView>>(await api.get('/alerts', token)).items;
/** Events this person got since the last call, oldest first. */
async function news(token: string): Promise<string[]> {
  const fresh = (await list(token)).filter((a) => a.isNew).map((a) => a.event);
  as(await api.post('/alerts/read', {}, token));
  return fresh.reverse();
}
const browser = (name: string, locale = 'en') => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
  keys: {
    p256dh: randomBytes(65).toString('base64url'),
    auth: randomBytes(16).toString('base64url'),
  },
  locale,
});
/** With keys like a real browser makes them. */
const realBrowser = () => {
  const ecdh = createECDH('prime256v1');
  return {
    ...browser('real'),
    keys: { p256dh: ecdh.generateKeys('base64url'), auth: randomBytes(16).toString('base64url') },
  };
};
const push = async () => {
  pushed.length = 0;
  while (await alerts.send());
  return pushed.map((p) => [p.endpoint.split('/').pop(), p.title]);
};
async function order(): Promise<OrderView> {
  const body = {
    checkoutId: randomUUID(),
    addressId: home.id,
    items: [{ variantId: product.variants[0]!.id, qty: 1 }],
    paymentMethod: 'cod',
    expectedTotalPaise: 23000,
  };
  return as<OrderView[]>(await api.post('/orders', body, cust.accessToken), 201)[0]!;
}

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  api = client(app, await app.getUrl());
  prisma = app.get(PrismaService);
  alerts = app.get(AlertsService);
  const sender: PushSender = (to, m) => {
    pushed.push({ endpoint: to.endpoint, title: m.title, path: m.path });
    return Promise.resolve(answer);
  };
  Object.assign(alerts, { push: sender });
  owner = (await api.login(TEST_ADMIN_PHONE)).accessToken;
  shop = await api.login('9876500041');
  cust = await api.login('9876500042');
  ram = (await api.login('9876500043')).accessToken;
  shyam = (await api.login('9876500044')).accessToken;
  const a = {
    name: 'Sita Devi',
    phone: '9876500042',
    line1: 'Ward 5, Naya Bazar',
    city: 'bettiah',
    pincode: '845438',
  };
  home = as(await api.post('/addresses', a, cust.accessToken), 201);
});
after(async () => {
  await app?.close();
});

test('shop: staff hear about the application, the shop about the answer', async () => {
  const form = {
    shopName: 'Lal Store',
    ownerName: 'Raj Kumar',
    phone: '9876500041',
    city: 'bettiah',
    addressLine: 'Lal Bazar, near clock tower',
    pincode: '845438',
  };
  const { vendor } = as<{ vendor: VendorView }>(await api.put('/vendor', form, shop.accessToken));
  as(await api.put('/vendor', { ...form, description: 'Grocery' }, shop.accessToken));
  const [first] = await list(owner);
  assert.deepEqual(
    [first?.event, first?.vars, first?.path],
    ['staff_shop', { name: 'Lal Store' }, '/admin/vendors'],
  );
  assert.deepEqual(await news(owner), ['staff_shop'], 'a small edit is no news');
  as(await api.post(`/admin/shop/vendors/${vendor.id}/status`, { status: 'approved' }, owner));
  assert.deepEqual(await news(shop.accessToken), ['shop_approved']);
  const cats = as<AdminCategory[]>(await api.get('/admin/shop/categories', owner));
  const p = {
    name: 'Atta',
    status: 'active',
    categoryId: cats[0]!.id,
    variants: [{ label: '5 kg', pricePaise: 20000, mrpPaise: 20000, stock: 50 }],
  };
  product = as(await api.post('/vendor/products', p, shop.accessToken), 201);
});

test('a new login is told; other kinds of messages in the table are left alone', async () => {
  const userId = cust.user.id;
  const old = { userId, channel: 'in_app' as const, event: 'auth.new_login', body: 'x', data: {} };
  await prisma.notification.create({ data: old });
  assert.deepEqual(await news(cust.accessToken), []);
  await api.login('9876500042');
  const [a] = await list(cust.accessToken);
  assert.deepEqual(
    [a?.event, a?.path, await news(cust.accessToken)],
    ['new_login', '/account', ['new_login']],
  );
});

test('order: each side hears what the other did, never its own action', async () => {
  await push();
  as(await api.post('/alerts/push', browser('shop', 'hi'), shop.accessToken));
  const o = await order();
  const [p] = await push();
  assert.equal(p?.[0], 'shop');
  assert.match(p?.[1] ?? '', new RegExp(`नया ऑर्डर ${o.number}, ₹230`));
  assert.deepEqual(await push(), [], 'never twice');
  assert.deepEqual(as(await api.get('/alerts/unread', shop.accessToken)), { count: 1 });
  const set = (status: string, more = {}) =>
    api.post(`/vendor/orders/${o.id}/status`, { status, ...more }, shop.accessToken);
  for (const s of ['accepted', 'packed', 'out_for_delivery']) as(await set(s));
  as(await set('delivered', { code: o.deliveryCode }));
  assert.deepEqual(await news(cust.accessToken), [
    'order_accepted',
    'order_out',
    'order_delivered',
  ]);
  const item = { itemId: o.items[0]!.id, qty: 1 };
  const r = as<OrderView>(
    await api.post(
      `/orders/${o.id}/returns`,
      { reason: 'damaged', items: [item] },
      cust.accessToken,
    ),
  );
  const no = { status: 'rejected', reason: 'It was fine' };
  as(await api.post(`/vendor/returns/${r.returns[0]!.id}/status`, no, shop.accessToken));
  assert.deepEqual(await news(shop.accessToken), ['shop_order', 'shop_return']);
  assert.deepEqual(await news(cust.accessToken), ['return_rejected']);

  const two = await order();
  as(await api.post(`/orders/${two.id}/cancel`, { reason: 'Changed my mind' }, cust.accessToken));
  assert.deepEqual(await news(shop.accessToken), ['shop_order', 'shop_order_cancelled']);
  assert.deepEqual(await news(cust.accessToken), []);
});

test('booking: free workers hear about a job, and about losing it', async () => {
  const cards = as<ServiceCategoryCard[]>(await api.get('/services/categories?city=bettiah'));
  const electrician = cards.find((c) => c.slug === 'electrician')!.id;
  for (const [token, phone] of [
    [ram, '9876500043'],
    [shyam, '9876500044'],
  ] as const) {
    const form = {
      name: 'Ram Prasad',
      phone,
      city: 'bettiah',
      addressLine: 'Station Road, Bettiah',
      pincode: '845438',
      experienceYears: 6,
      categoryIds: [electrician],
    };
    const { provider } = as<{ provider: ProviderView }>(await api.put('/provider', form, token));
    const ok = { status: 'approved', idChecked: true };
    as(await api.post(`/admin/services/providers/${provider.id}/status`, ok, owner));
    assert.deepEqual(await news(token), ['work_approved']);
  }
  const { services } = as<ServiceCategoryView>(
    await api.get('/services/categories/electrician?city=bettiah'),
  );
  const slots = as<ServiceSlot[]>(
    await api.get('/services/slots?city=bettiah&category=electrician&minutes=60'),
  );
  const body = {
    requestId: randomUUID(),
    addressId: home.id,
    category: 'electrician',
    items: [{ serviceId: services[0]!.id, qty: 1 }],
    slotStart: slots.at(-5)!.start,
    expectedTotalPaise: services[0]!.pricePaise,
  };
  const b = as<BookingView>(await api.post('/bookings', body, cust.accessToken), 201);
  assert.deepEqual([await news(ram), await news(shyam)], [['job_new'], ['job_new']]);
  as(await api.post(`/provider/jobs/${b.id}/accept`, {}, ram));
  const back = { status: 'requested', reason: 'My bike broke down' };
  as(await api.post(`/provider/jobs/${b.id}/status`, back, ram));
  assert.deepEqual(await news(cust.accessToken), ['booking_assigned', 'booking_waiting']);
  assert.deepEqual([await news(ram), await news(shyam)], [[], ['job_new']]);
  as(await api.post(`/provider/jobs/${b.id}/accept`, {}, shyam));
  as(await api.post(`/bookings/${b.id}/cancel`, { reason: 'Not needed' }, cust.accessToken));
  assert.deepEqual(await news(shyam), ['job_cancelled']);
  assert.deepEqual(await news(cust.accessToken), ['booking_assigned']);
});

test('push: only to real push services, and to who is logged in there now', async () => {
  const bad = { ...browser('x'), endpoint: 'https://localhost/steal' };
  assert.equal((await api.post('/alerts/push', bad, cust.accessToken)).status, 400);
  assert.equal((await api.get('/alerts')).status, 401);
  const key = as<{ key: string }>(await api.get('/alerts/push/key', cust.accessToken));
  assert.equal(Buffer.from(key.key, 'base64url').length, 65);

  // The shop's browser is now used by the customer.
  as(await api.post('/alerts/push', browser('shop'), cust.accessToken));
  await push();
  const o = await order();
  assert.deepEqual(await push(), [], 'the shop has no browser any more');
  const cancel = { status: 'rejected', reason: 'Out of stock' };
  as(await api.post(`/vendor/orders/${o.id}/status`, cancel, shop.accessToken));
  assert.deepEqual(
    (await push()).map((p) => p[0]),
    ['shop'],
  );

  // Logged out: nothing more, although the browser never told us.
  await prisma.refreshToken.updateMany({
    where: { userId: cust.user.id },
    data: { revokedAt: new Date() },
  });
  const two = await order();
  as(await api.post(`/vendor/orders/${two.id}/status`, cancel, shop.accessToken));
  assert.deepEqual(await push(), []);

  // The browser gave its address up.
  as(await api.post('/alerts/push', browser('old'), shop.accessToken));
  answer = 'gone';
  await order();
  assert.equal((await push()).length, 1);
  assert.equal(await prisma.device.count({ where: { userId: shop.user.id } }), 0);
});

test('push: the answer of the push service is understood', async () => {
  const m = { id: '1', title: 'Hi', path: '/' };
  const keys = webpush.generateVAPIDKeys();
  for (const [code, want] of [
    [201, 'sent'],
    [410, 'gone'],
    [404, 'gone'],
    [500, 'failed'],
  ] as const) {
    const send = webPushSender(new Logger(), () =>
      code === 201
        ? Promise.resolve({ statusCode: code, body: '', headers: {} })
        : Promise.reject(Object.assign(new Error('no'), { statusCode: code })),
    );
    assert.equal(await send(browser('a'), m, keys, 'https://nextzen.example'), want);
  }
  // The message can really be encrypted and signed with our kind of keys.
  const ready = webpush.generateRequestDetails(realBrowser(), JSON.stringify(m), {
    vapidDetails: { subject: 'https://nextzen.example', ...keys },
  });
  assert.match(String(ready.headers.Authorization), /^vapid /);
});
