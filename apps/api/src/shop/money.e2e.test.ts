import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import type {
  AddressView,
  AdminCategory,
  AdminCoupon,
  CartQuote,
  CouponView,
  OrderView,
  Paged,
  PartnerAccount,
  PartnerBalance,
  ReturnJob,
  VendorProduct,
  VendorView,
} from '@nextzen/shared';
import { PrismaService } from '../prisma/prisma.service';
import { client } from '../test/http';

// Coupons, returns and partner accounts, through the real API.
let app: INestApplication;
let api: ReturnType<typeof client>;
let prisma: PrismaService;
let owner: string;
let cust: string;
let other: string;
const seller: string[] = [];
const shop: VendorView[] = [];
const product: VendorProduct[] = []; // 0: atta ₹200 (food), 1: shirt ₹300 (other shop)
const home = new Map<string, string>();

const as = <T>(r: { status: number; body: unknown }, status = 200): T => {
  assert.equal(r.status, status, JSON.stringify(r.body));
  return r.body as T;
};
type Line = [product: 0 | 1, qty: number];
const lines = (l: Line[]) => l.map(([p, qty]) => ({ variantId: product[p]!.variants[0]!.id, qty }));
const quote = async (token: string, l: Line[], coupon?: string) =>
  as<CartQuote>(
    await api.post(
      `/cart/quote?city=bettiah${coupon ? `&coupon=${coupon}` : ''}`,
      { items: lines(l) },
      token,
    ),
  );
const checkout = (token: string, l: Line[], expectedTotalPaise: number, coupon?: string) =>
  api.post(
    '/orders',
    {
      checkoutId: randomUUID(),
      addressId: home.get(token),
      items: lines(l),
      paymentMethod: 'cod',
      expectedTotalPaise,
      coupon,
    },
    token,
  );
async function deliver(token: string, o: OrderView, s: number): Promise<OrderView> {
  for (const status of ['accepted', 'packed', 'out_for_delivery'])
    as(await api.post(`/vendor/orders/${o.id}/status`, { status }, seller[s]));
  const body = { status: 'delivered', code: o.deliveryCode };
  as(await api.post(`/vendor/orders/${o.id}/status`, body, seller[s]));
  return as(await api.get(`/orders/${o.id}`, token));
}
const account = async (s: number) =>
  as<PartnerAccount>(await api.get('/vendor/account', seller[s]));
const stock = async (p: number) =>
  (await prisma.productVariant.findUniqueOrThrow({ where: { id: product[p]!.variants[0]!.id } }))
    .stock;

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  api = client(app, await app.getUrl());
  prisma = app.get(PrismaService);
  const login = async (phone: string) => (await api.login(phone)).accessToken;
  owner = await login(TEST_ADMIN_PHONE);
  cust = await login('9876500023');
  other = await login('9876500024');
  for (const token of [cust, other]) {
    const a = {
      name: 'Sita Devi',
      phone: '9876500023',
      line1: 'Ward 5, Naya Bazar',
      city: 'bettiah',
      pincode: '845438',
    };
    home.set(token, as<AddressView>(await api.post('/addresses', a, token), 201).id);
  }
  const cats = as<AdminCategory[]>(await api.get('/admin/shop/categories', owner));
  for (const [i, name, slug, rupees] of [
    [0, 'Atta', 'grocery', 200],
    [1, 'Shirt', 'fashion', 300],
  ] as const) {
    seller[i] = await login(`987650002${i}`);
    const form = {
      shopName: `Shop ${name}`,
      ownerName: 'Raj Kumar',
      phone: `987650002${i}`,
      city: 'bettiah',
      addressLine: 'Lal Bazar, near clock tower',
      pincode: '845438',
    };
    const { vendor } = as<{ vendor: VendorView }>(await api.put('/vendor', form, seller[i]));
    shop[i] = vendor;
    as(await api.post(`/admin/shop/vendors/${vendor.id}/status`, { status: 'approved' }, owner));
    product[i] = as(
      await api.post(
        '/vendor/products',
        {
          name,
          status: 'active',
          categoryId: cats.find((c) => c.slug === slug)!.id,
          variants: [{ label: 'One', pricePaise: rupees * 100, mrpPaise: rupees * 100, stock: 50 }],
        },
        seller[i],
      ),
      201,
    );
  }
});
after(async () => {
  await app?.close();
});

const coupon = (extra = {}) => ({
  code: 'SAVE50',
  titleEn: '₹50 off',
  titleHi: '₹50 की छूट',
  kind: 'flat',
  value: 5000,
  minOrderPaise: 40000,
  ...extra,
});

test('coupon: staff make it, the cart shows it or why not', async () => {
  assert.equal((await api.post('/admin/shop/coupons', coupon(), cust)).status, 403);
  as(await api.post('/admin/shop/coupons', coupon(), owner), 201);
  assert.equal((await api.post('/admin/shop/coupons', coupon(), owner)).status, 409);
  as(
    await api.post(
      '/admin/shop/coupons',
      coupon({ code: 'OLD', endsAt: '2020-01-01T00:00:00.000Z' }),
      owner,
    ),
    201,
  );
  as(
    await api.post('/admin/shop/coupons', coupon({ code: 'SECRET', isPublic: false }), owner),
    201,
  );
  const open = as<CouponView[]>(await api.get('/shop/coupons'));
  assert.deepEqual(
    open.map((c) => c.code),
    ['SAVE50'],
  );

  assert.equal((await quote(cust, [[0, 1]], 'NOPE')).coupon?.problem, 'unknown');
  assert.equal((await quote(cust, [[0, 1]], 'OLD')).coupon?.problem, 'unknown');
  const small = await quote(cust, [[0, 1]], 'SAVE50');
  assert.deepEqual([small.coupon?.problem, small.totalPaise], ['min_order', 23000]);
  // ₹200 + ₹300 in two shops: the ₹50 is shared 20 : 30.
  const both: Line[] = [
    [0, 1],
    [1, 1],
  ];
  const q = await quote(cust, both, 'save50');
  assert.deepEqual([q.coupon?.problem, q.discountPaise, q.totalPaise], [null, 5000, 51000]);
  assert.deepEqual(q.shops.map((s) => s.discountPaise).sort(), [2000, 3000]);
});

test('coupon: used once per customer, also when two checkouts race', async () => {
  assert.equal((await checkout(cust, [[0, 1]], 23000, 'SAVE50')).status, 409, 'too small');
  assert.equal((await checkout(cust, [[0, 3]], 60000, 'SAVE50')).status, 409, 'old total');
  const race = await Promise.all([0, 1, 2].map(() => checkout(cust, [[0, 3]], 55000, 'SAVE50')));
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409, 409]);
  const [o] = race.find((r) => r.status === 201)!.body as unknown as OrderView[];
  assert.deepEqual([o!.discountPaise, o!.couponCode, o!.totalPaise], [5000, 'SAVE50', 55000]);
  assert.equal((await quote(cust, [[0, 3]], 'SAVE50')).coupon?.problem, 'used');

  // A cancelled order gives the coupon back.
  as(await api.post(`/orders/${o!.id}/cancel`, { reason: 'Ordered by mistake' }, cust));
  assert.equal((await quote(cust, [[0, 3]], 'SAVE50')).coupon?.problem, null);

  const [c] = as<AdminCoupon[]>(await api.get('/admin/shop/coupons', owner)).filter(
    (x) => x.code === 'SAVE50',
  );
  const { id, uses, givenPaise, ...data } = c!;
  assert.deepEqual([uses, givenPaise], [0, 0]);
  as(await api.put(`/admin/shop/coupons/${id}`, { ...data, maxUses: 1 }, owner));
  as(await checkout(other, [[0, 3]], 55000, 'SAVE50'), 201);
  assert.equal((await quote(cust, [[0, 3]], 'SAVE50')).coupon?.problem, 'used_up');
  as(
    await api.put(
      `/admin/shop/coupons/${id}`,
      { ...data, maxUses: null, perCustomer: 5, firstOrderOnly: true },
      owner,
    ),
  );
  assert.equal((await quote(other, [[0, 3]], 'SAVE50')).coupon?.problem, 'first_order');
  as(await api.put(`/admin/shop/coupons/${id}`, { ...data, perCustomer: 5 }, owner));
});

let order: OrderView;
const ask = (id: string, body: object, token = cust) =>
  api.post(`/orders/${id}/returns`, body, token);

test('delivery puts commission and coupon on the shop’s account', async () => {
  // 3 × ₹300 shirts, ₹50 off: customer pays ₹850, commission ₹90.
  const [o] = as<OrderView[]>(await checkout(cust, [[1, 3]], 85000, 'SAVE50'), 201);
  const item = { itemId: o!.items[0]!.id, qty: 1 };
  assert.equal((await ask(o!.id, { reason: 'damaged', items: [item] })).status, 400, 'too early');
  assert.equal((await account(1)).balancePaise, 0);
  order = await deliver(cust, o!, 1);
  const a = await account(1);
  assert.deepEqual([a.balancePaise, a.total, a.lines[0]?.ref], [-4000, 2, order.number]);
  assert.ok(order.returnUntil && order.items[0]?.canChangeMind);
});

test('return: request, shop accepts, code, money and stock are right', async () => {
  const itemId = order.items[0]!.id;
  const body = { reason: 'changed_mind', items: [{ itemId, qty: 1 }] };
  assert.equal((await ask(order.id, body, other)).status, 404);
  const tooMany = { ...body, items: [{ itemId, qty: 4 }] };
  assert.equal((await ask(order.id, tooMany)).status, 400);
  let o = as<OrderView>(await ask(order.id, body));
  // ₹300 minus a third of the ₹50 coupon.
  assert.deepEqual([o.returns[0]?.refundPaise, o.returns[0]?.returnCode], [28334, null]);
  assert.equal((await ask(order.id, body)).status, 409, 'one at a time');
  const url = `/vendor/returns/${o.returns[0]!.id}/status`;
  assert.equal((await api.post(url, { status: 'approved' }, seller[0])).status, 404);
  assert.equal(
    (await api.post(url, { status: 'completed', code: '0000' }, seller[1])).status,
    409,
    'not accepted yet',
  );
  const job = as<ReturnJob>(await api.post(url, { status: 'approved' }, seller[1]));
  assert.equal(job.returnCode, null, 'the shop never sees the code');
  assert.match(job.customer.address, /Naya Bazar/);

  o = as(await api.get(`/orders/${order.id}`, cust));
  const code = o.returns[0]!.returnCode!;
  const wrong = code === '1111' ? '2222' : '1111';
  assert.equal((await api.post(url, { status: 'completed', code: wrong }, seller[1])).status, 400);
  const before = await stock(1);
  const done = await Promise.all(
    [0, 1].map(() => api.post(url, { status: 'completed', code, restock: true }, seller[1])),
  );
  assert.deepEqual(done.map((r) => r.status).sort(), [200, 409]);
  assert.equal(await stock(1), before + 1);
  o = as(await api.get(`/orders/${order.id}`, cust));
  assert.deepEqual([o.refundedPaise, o.paymentStatus, o.items[0]?.returnedQty], [28334, 'paid', 1]);
  // Commission −30, coupon share −16.66: account is +30 − 16.66 better or worse.
  assert.equal((await account(1)).balancePaise, -4000 + 3000 - 1666);
});

test('return: refused by the shop, allowed by staff, then everything adds up to zero', async () => {
  const itemId = order.items[0]!.id;
  const rest = { reason: 'damaged', note: 'Torn', items: [{ itemId, qty: 2 }] };
  let o = as<OrderView>(await ask(order.id, rest));
  as(await api.post(`/orders/${order.id}/returns/${o.returns[0]!.id}/cancel`, {}, cust));
  o = as<OrderView>(await ask(order.id, rest));
  const { id, refundPaise } = o.returns[0]!;
  assert.equal(refundPaise, 85000 - 28334);
  const no = { status: 'rejected', reason: 'Not torn when delivered' };
  as(await api.post(`/vendor/returns/${id}/status`, no, seller[1]));
  const url = `/admin/shop/returns/${id}/status`;
  assert.equal((await api.post(url, { status: 'approved', reason: 'x y z' }, cust)).status, 403);
  as(await api.post(url, { status: 'approved', reason: 'Photo shows damage' }, owner));
  as(await api.post(url, { status: 'completed', reason: 'Customer confirmed by phone' }, owner));
  o = as(await api.get(`/orders/${order.id}`, cust));
  assert.deepEqual([o.refundedPaise, o.paymentStatus], [85000, 'refunded']);
  assert.equal((await account(1)).balancePaise, 0, 'a full return leaves nothing owed');
  assert.equal((await ask(order.id, rest)).status, 400, 'nothing left to return');
  const all = as<Paged<ReturnJob>>(await api.get('/admin/shop/returns?group=all', owner));
  assert.equal(all.total, 3);
});

test('return: food only when something is wrong, delivery charge back, and only for some days', async () => {
  const [o] = as<OrderView[]>(await checkout(cust, [[0, 1]], 23000), 201);
  const { id, items } = await deliver(cust, o!, 0);
  const item = [{ itemId: items[0]!.id, qty: 1 }];
  assert.equal((await ask(id, { reason: 'changed_mind', items: item })).status, 400);
  const r = as<OrderView>(await ask(id, { reason: 'expired', items: item }));
  assert.equal(r.returns[0]?.refundPaise, 23000, 'whole order faulty: delivery is refunded too');
  as(await api.post(`/orders/${id}/returns/${r.returns[0]!.id}/cancel`, {}, cust));
  const deliveredAt = new Date(Date.now() - 8 * 86_400_000);
  await prisma.order.update({ where: { id }, data: { deliveredAt } });
  assert.equal((await ask(id, { reason: 'expired', items: item })).status, 400);
});

test('accounts: staff record payments once, partners see only their own', async () => {
  assert.equal((await api.get('/admin/accounts', seller[0])).status, 403);
  const url = `/admin/accounts/vendor/${shop[0]!.id}/entries`;
  const pay = {
    requestId: randomUUID(),
    kind: 'received',
    amountPaise: 1500,
    reference: 'UPI 4411',
  };
  assert.equal((await api.post(url, { ...pay, reference: '' }, owner)).status, 400);
  as(await api.post(url, pay, owner));
  const a = as<PartnerAccount>(await api.post(url, pay, owner));
  assert.deepEqual([a.balancePaise, a.total], [-500, 2]);
  assert.equal((await api.post(url.replace(shop[0]!.id, randomUUID()), pay, owner)).status, 404);

  as(await api.put('/vendor/account/upi', { upiId: 'raj@oksbi' }, seller[0]));
  as(
    await api.put('/admin/accounts/settings', { upiId: 'nextzen@ybl', upiName: 'Nextzen' }, owner),
  );
  const mine = await account(0);
  assert.deepEqual([mine.upiId, mine.payTo?.upiId], ['raj@oksbi', 'nextzen@ybl']);
  assert.equal((await account(1)).lines.length, 4);

  const list = as<Paged<PartnerBalance>>(await api.get('/admin/accounts?q=atta', owner));
  assert.deepEqual(
    [list.total, list.items[0]?.balancePaise, list.items[0]?.upiId],
    [1, -500, 'raj@oksbi'],
  );
  as(await api.get('/admin/accounts?type=provider', owner));
  assert.equal((await api.get(`/admin/accounts/other/${shop[0]!.id}`, owner)).status, 400);
});
