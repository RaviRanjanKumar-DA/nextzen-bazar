import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import type {
  AddressView,
  AdminCategory,
  CartQuote,
  OrderView,
  Paged,
  ProductList,
  ProductView,
  ShopSettings,
  VendorProduct,
  VendorStats,
  VendorView,
} from '@nextzen/shared';
import { PrismaService } from '../prisma/prisma.service';
import { client } from '../test/http';

let app: INestApplication;
let base: string;
let api: ReturnType<typeof client>;
let prisma: PrismaService;
let owner: string; // super admin
let seller: string;
let seller2: string;
let cust: string;
let other: string;
let grocery: string;
let atta: VendorProduct;
let soap: VendorProduct;
let home: AddressView;

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const shopForm = (shopName: string, city = 'bettiah') => ({
  shopName,
  ownerName: 'Raj Kumar',
  phone: '9876500001',
  city,
  addressLine: 'Lal Bazar, near clock tower',
  pincode: '845438',
});
const as = <T>(r: { status: number; body: unknown }, status = 200): T => {
  assert.equal(r.status, status, JSON.stringify(r.body));
  return r.body as T;
};
const variant = async (id: string) => prisma.productVariant.findUniqueOrThrow({ where: { id } });
const order = (items: { variantId: string; qty: number }[], total: number, extra = {}) => ({
  checkoutId: randomUUID(),
  addressId: home.id,
  items,
  paymentMethod: 'cod',
  expectedTotalPaise: total,
  ...extra,
});

async function openShop(token: string, form: object): Promise<VendorView> {
  const { vendor } = as<{ vendor: VendorView }>(await api.put('/vendor', form, token));
  return as(
    await api.post(`/admin/shop/vendors/${vendor.id}/status`, { status: 'approved' }, owner),
  );
}

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  base = await app.getUrl();
  api = client(app, base);
  prisma = app.get(PrismaService);
  owner = (await api.login(TEST_ADMIN_PHONE)).accessToken;
  seller = (await api.login('9876500001')).accessToken;
  seller2 = (await api.login('9876500002')).accessToken;
  cust = (await api.login('9876500003')).accessToken;
  other = (await api.login('9876500004')).accessToken;
});

after(async () => {
  await app?.close();
});

test('seller applies, waits, and can sell only after approval', async () => {
  assert.equal(
    (await api.put('/vendor', { ...shopForm('Raj Kirana'), city: 'patna' }, seller)).status,
    400,
    'city is not live',
  );
  const { vendor } = as<{ vendor: VendorView }>(
    await api.put('/vendor', shopForm('Raj Kirana Store'), seller),
  );
  assert.equal(vendor.status, 'pending');
  assert.equal(vendor.slug, 'raj-kirana-store');
  assert.equal((await api.get('/vendor/products', seller)).status, 403);
  assert.equal((await api.get('/shop/stores/raj-kirana-store')).status, 404);

  const path = `/admin/shop/vendors/${vendor.id}/status`;
  assert.equal((await api.post(path, { status: 'approved' }, seller)).status, 403);
  as(await api.post(path, { status: 'rejected', reason: 'Address not clear' }, owner));
  const again = as<{ vendor: VendorView }>(
    await api.put('/vendor', shopForm('Raj Kirana Store'), seller),
  );
  assert.equal(again.vendor.status, 'pending', 'a corrected application goes back in the queue');
  as(await api.post(path, { status: 'approved' }, owner));
  as(await api.get('/vendor/products', seller));
  await openShop(seller2, { ...shopForm('Moti Fashion', 'motihari'), phone: '9876500002' });
});

test('photos: real images only, public to read', async () => {
  const send = (body: Buffer, type = 'image/png', token = seller) =>
    fetch(`${base}/v1/files/images`, {
      method: 'POST',
      headers: { 'content-type': type, authorization: `Bearer ${token}` },
      body: new Uint8Array(body),
    });
  assert.equal((await send(Buffer.from('<svg/>'.repeat(5)))).status, 400);
  assert.equal((await send(PNG, 'image/png', cust)).status, 403);
  assert.equal((await send(Buffer.alloc(5 * 1024 * 1024))).status, 413);
  const up = await send(PNG);
  assert.equal(up.status, 201);
  const { id } = (await up.json()) as { id: string };
  const img = await fetch(`${base}/v1/files/${id}`);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.equal(img.headers.get('cross-origin-resource-policy'), 'cross-origin');
  assert.deepEqual(Buffer.from(await img.arrayBuffer()), PNG);

  const cats = as<AdminCategory[]>(await api.get('/shop/categories'));
  grocery = cats.find((c) => c.slug === 'grocery')!.id;
  const body = {
    name: 'Aashirvaad Atta',
    nameHi: 'आशीर्वाद आटा',
    brand: 'Aashirvaad',
    categoryId: grocery,
    status: 'active',
    imageIds: [id],
    variants: [
      { label: '10 kg', mrpPaise: 52000, pricePaise: 48000, stock: 5 },
      { label: '5 kg', mrpPaise: 28000, pricePaise: 25000, stock: 3 },
    ],
  };
  assert.equal(
    (await api.post('/vendor/products', { ...body, imageIds: [randomUUID()] }, seller)).status,
    400,
  );
  assert.equal((await api.post('/vendor/products', body, seller2)).status, 400, 'not their photo');
  atta = as(await api.post('/vendor/products', body, seller), 201);
  soap = as(
    await api.post(
      '/vendor/products',
      {
        ...body,
        name: 'Neem Soap',
        nameHi: undefined,
        brand: undefined,
        imageIds: [],
        variants: [{ label: '100 g', mrpPaise: 4000, pricePaise: 3500, stock: 10 }],
      },
      seller,
    ),
    201,
  );
  assert.equal((await api.put(`/vendor/products/${atta.id}`, body, seller2)).status, 404);
});

test('search: words in any order, Hindi, spelling mistakes, filters, city', async () => {
  const find = async (qs: string) =>
    as<ProductList>(await api.get(`/shop/products?city=bettiah&${qs}`));
  assert.equal((await find('q=atta%20aashirvaad')).items[0]?.slug, atta.slug);
  assert.equal((await find(`q=${encodeURIComponent('आटा')}`)).total, 1);
  const typo = await find('q=ashirwad%20ata');
  assert.equal(typo.items[0]?.slug, atta.slug);
  assert.equal(typo.fuzzy, true);
  assert.equal((await find('q=laptop')).total, 0);
  assert.equal((await find('q=100%25')).total, 0, '% is not a wildcard');
  assert.equal((await find('maxRupees=100')).items[0]?.slug, soap.slug);
  assert.deepEqual(
    (await find('sort=price_desc')).items.map((i) => i.slug),
    [atta.slug, soap.slug],
  );
  assert.equal((await find('')).items.find((i) => i.slug === atta.slug)?.variantLabel, '5 kg');
  assert.equal(as<ProductList>(await api.get('/shop/products?city=motihari')).total, 0);
  assert.equal(as<ProductList>(await api.get('/shop/products?city=patna')).total, 0);
  const p = as<ProductView>(await api.get(`/shop/products/${atta.slug}`));
  assert.deepEqual(
    p.variants.map((v) => v.label),
    ['10 kg', '5 kg'],
    "the seller's own order",
  );
  assert.equal(p.shop.shopName, 'Raj Kirana Store');
});

test('addresses: one default, other people cannot touch them', async () => {
  const a = { name: 'Sita', phone: '9876500003', line1: 'Ward 5, Naya Bazar', city: 'bettiah' };
  home = as(await api.post('/addresses', { ...a, pincode: '845438' }, cust), 201);
  assert.equal(home.isDefault, true);
  const two = as<AddressView>(
    await api.post('/addresses', { ...a, pincode: '845438', isDefault: true }, cust),
    201,
  );
  let list = as<AddressView[]>(await api.get('/addresses', cust));
  assert.deepEqual(
    list.map((x) => [x.id, x.isDefault]),
    [
      [two.id, true],
      [home.id, false],
    ],
  );
  assert.equal((await api.del(`/addresses/${two.id}`, other)).status, 404);
  as(await api.del(`/addresses/${two.id}`, cust));
  list = as(await api.get('/addresses', cust));
  assert.deepEqual([list.length, list[0]?.isDefault], [1, true]);
  assert.equal(
    (await api.post('/addresses', { ...a, city: 'patna', pincode: '800001' }, cust)).status,
    400,
  );
});

test('cart: server prices, delivery fee, problems, merge on login', async () => {
  const five = atta.variants[1]!.id;
  const quote = async (items: object[], city = 'bettiah') =>
    as<CartQuote>(await api.post(`/shop/quote?city=${city}`, { items }));
  let q = await quote([{ variantId: five, qty: 1 }]);
  assert.deepEqual([q.subtotalPaise, q.deliveryPaise, q.totalPaise], [25000, 3000, 28000]);
  assert.equal(q.shops[0]?.toFreeDeliveryPaise, 24900);
  q = await quote([{ variantId: five, qty: 2 }]);
  assert.deepEqual([q.deliveryPaise, q.canOrder], [0, true], 'free from ₹499');
  q = await quote([{ variantId: five, qty: 4 }]);
  assert.deepEqual(
    [q.shops[0]?.lines[0]?.problem, q.canOrder, q.totalPaise],
    ['low_stock', false, 0],
  );
  q = await quote([{ variantId: five, qty: 1 }], 'motihari');
  assert.equal(q.shops[0]?.lines[0]?.problem, 'other_city');
  q = await quote([{ variantId: randomUUID(), qty: 1 }]);
  assert.deepEqual([q.missing.length, q.canOrder], [1, false]);

  const soapV = soap.variants[0]!.id;
  as(await api.put('/cart', { items: [{ variantId: five, qty: 2 }] }, cust));
  const merged = as<{ items: { variantId: string; qty: number }[] }>(
    await api.post(
      '/cart/merge',
      {
        items: [
          { variantId: five, qty: 1 },
          { variantId: soapV, qty: 3 },
          { variantId: randomUUID(), qty: 1 },
        ],
      },
      cust,
    ),
  );
  assert.deepEqual(
    new Map(merged.items.map((i) => [i.variantId, i.qty])),
    new Map([
      [five, 2],
      [soapV, 3],
    ]),
  );
});

test('checkout: right total only, no double order, stock taken, cart emptied', async () => {
  const five = atta.variants[1]!.id;
  const items = [{ variantId: five, qty: 2 }];
  const cheat = await api.post('/orders', order(items, 100), cust);
  assert.equal(cheat.status, 409);
  assert.equal((cheat.body.error?.details as { reason: string }).reason, 'price_changed');
  assert.equal((await api.post('/orders', order(items, 50000), other)).status, 400, 'not theirs');

  const body = order(items, 50000);
  const tries = await Promise.all([1, 2, 3].map(() => api.post('/orders', body, cust)));
  const ids = tries.map((t) => as<OrderView[]>(t, 201)[0]!.id);
  assert.equal(new Set(ids).size, 1, 'three taps, one order');
  assert.equal((await variant(five)).stock, 1);
  const cart = as<{ items: { variantId: string }[] }>(await api.get('/cart', cust));
  assert.ok(!cart.items.some((i) => i.variantId === five));

  // The last one: two people at the same moment, exactly one gets it.
  const last = [{ variantId: five, qty: 1 }];
  const race = await Promise.all([
    api.post('/orders', order(last, 28000), cust),
    api.post('/orders', order(last, 28000), cust),
  ]);
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await variant(five)).stock, 0);

  const ten = [{ variantId: atta.variants[0]!.id, qty: 1 }];
  const own = await prisma.address.create({
    data: {
      userId: (await prisma.user.findUniqueOrThrow({ where: { phone: '+919876500001' } })).id,
      cityId: (await prisma.city.findUniqueOrThrow({ where: { slug: 'bettiah' } })).id,
      name: 'Raj',
      phone: '+919876500001',
      line1: 'Lal Bazar',
      cityName: 'Bettiah',
      state: 'Bihar',
      pincode: '845438',
    },
  });
  const self = await api.post('/orders', order(ten, 51000, { addressId: own.id }), seller);
  assert.equal(self.status, 400);
  assert.match(String(self.body.error?.message), /own shop/);
});

test('order life: shop accepts, packs, sends; delivery needs the customer’s code; review', async () => {
  const mine = as<Paged<OrderView>>(await api.get('/orders', cust));
  const o = mine.items.find((x) => x.totalPaise === 50000)!;
  assert.match(o.number, /^NZ1000\d\d$/);
  assert.match(o.deliveryCode!, /^\d{4}$/);
  assert.equal(o.commissionPaise, null);
  assert.equal((await api.get(`/orders/${o.id}`, other)).status, 404);

  const move = (b: object, token = seller) => api.post(`/vendor/orders/${o.id}/status`, b, token);
  assert.equal((await move({ status: 'accepted' }, seller2)).status, 404);
  assert.equal((await move({ status: 'packed' })).status, 409, 'must accept first');
  const v = as<OrderView>(await move({ status: 'accepted' }));
  assert.equal(v.deliveryCode, null, 'the shop never sees the code');
  assert.equal(v.commissionPaise, 5000);
  as(await move({ status: 'packed' }));
  assert.equal(
    (await api.post(`/orders/${o.id}/cancel`, { reason: 'Changed mind' }, cust)).status,
    409,
  );
  as(await move({ status: 'out_for_delivery' }));
  const wrong = o.deliveryCode === '0000' ? '1111' : '0000';
  assert.equal((await move({ status: 'delivered', code: wrong })).status, 400);
  const done = as<OrderView>(await move({ status: 'delivered', code: o.deliveryCode! }));
  assert.deepEqual([done.status, done.paymentStatus, done.ship.address], ['delivered', 'paid', '']);
  assert.match(done.ship.phone, /^•+0003$/);

  const stats = as<VendorStats>(await api.get('/vendor/stats', seller));
  assert.deepEqual([stats.deliveredToday, stats.salesTodayPaise, stats.toAccept], [1, 50000, 1]);

  const url = `/orders/${o.id}/items/${o.items[0]!.id}/review`;
  assert.equal((await api.post(url, { rating: 6 }, cust)).status, 400);
  assert.equal((await api.post(url, { rating: 5 }, other)).status, 404);
  as(await api.post(url, { rating: 4, comment: 'अच्छा आटा' }, cust), 201);
  assert.equal((await api.post(url, { rating: 1 }, cust)).status, 409);
  const p = as<ProductView>(await api.get(`/shop/products/${atta.slug}`));
  assert.deepEqual([p.rating, p.ratingCount, p.reviews[0]?.comment], [4, 1, 'अच्छा आटा']);
});

test('delivery code: five misses lock it, then only staff can finish', async () => {
  const items = [{ variantId: soap.variants[0]!.id, qty: 1 }];
  const [o] = as<OrderView[]>(await api.post('/orders', order(items, 6500), cust), 201);
  const move = (b: object) => api.post(`/vendor/orders/${o!.id}/status`, b, seller);
  for (const status of ['accepted', 'packed', 'out_for_delivery']) as(await move({ status }));
  const wrong = o!.deliveryCode === '0000' ? '1111' : '0000';
  await Promise.all([1, 2, 3, 4, 5].map(() => move({ status: 'delivered', code: wrong })));
  const locked = await move({ status: 'delivered', code: o!.deliveryCode! });
  assert.match(String(locked.body.error?.message), /Too many/);
  const url = `/admin/shop/orders/${o!.id}/status`;
  const b = { status: 'delivered', reason: 'Customer confirmed on phone' };
  assert.equal((await api.post(url, b, seller)).status, 403);
  assert.equal(as<OrderView>(await api.post(url, b, owner)).status, 'delivered');
});

test('cancel and reject put stock back; money rules come from admin settings', async () => {
  const id = soap.variants[0]!.id;
  const items = [{ variantId: id, qty: 2 }];
  const start = (await variant(id)).stock;
  const [a] = as<OrderView[]>(await api.post('/orders', order(items, 10000), cust), 201);
  assert.equal((await variant(id)).stock, start - 2);
  const c = as<OrderView>(
    await api.post(`/orders/${a!.id}/cancel`, { reason: 'By mistake' }, cust),
  );
  assert.deepEqual([c.status, c.paymentStatus, c.deliveryCode], ['cancelled', 'void', null]);
  const [r] = as<OrderView[]>(await api.post('/orders', order(items, 10000), cust), 201);
  as(
    await api.post(
      `/vendor/orders/${r!.id}/status`,
      { status: 'rejected', reason: 'No stock' },
      seller,
    ),
  );
  assert.equal((await variant(id)).stock, start);

  const s = as<ShopSettings>(await api.get('/admin/shop/settings', owner));
  assert.equal((await api.put('/admin/shop/settings', s, cust)).status, 403);
  as(await api.put('/admin/shop/settings', { ...s, codMaxPaise: 5000, deliveryPaise: 0 }, owner));
  const no = await api.post('/orders', order(items, 7000), cust);
  assert.equal((no.body.error?.details as { reason: string }).reason, 'cod_not_allowed');
  as(await api.put('/admin/shop/settings', s, owner));
});

test('off sale everywhere: closed shop, blocked product, suspended shop, shop module off', async () => {
  const items = [{ variantId: soap.variants[0]!.id, qty: 1 }];
  const problem = async () =>
    as<CartQuote>(await api.post('/shop/quote?city=bettiah', { items })).shops[0]?.lines[0]
      ?.problem;
  as(await api.put('/vendor/open', { isOpen: false }, seller));
  assert.equal(await problem(), 'shop_closed');
  as(await api.put('/vendor/open', { isOpen: true }, seller));

  as(await api.put(`/admin/shop/products/${soap.id}/blocked`, { blocked: true }, owner));
  assert.equal(await problem(), 'unavailable');
  const { id: _i, slug: _s, icon: _c, soldCount: _n, shopName: _m, ...edit } = soap;
  const body = { ...edit, nameHi: undefined, brand: undefined, description: undefined };
  assert.equal((await api.put(`/vendor/products/${soap.id}`, body, seller)).status, 403);
  as(await api.put(`/admin/shop/products/${soap.id}/blocked`, { blocked: false }, owner));
  // Editing keeps the kept variant's id and retires the rest.
  const saved = as<VendorProduct>(
    await api.put(
      `/vendor/products/${soap.id}`,
      {
        ...body,
        variants: [
          { ...soap.variants[0], stock: 7 },
          { label: '4 pack', mrpPaise: 16000, pricePaise: 12000, stock: 2 },
        ],
      },
      seller,
    ),
  );
  assert.equal(saved.variants[0]?.id, soap.variants[0]!.id);
  assert.equal(saved.variants.length, 2);

  const cats = as<AdminCategory[]>(await api.get('/admin/shop/categories', owner));
  const g = cats.find((c) => c.id === grocery)!;
  const cat = { nameEn: 'Ration', nameHi: g.nameHi, icon: g.icon, sortOrder: 1, isActive: true };
  as(await api.put(`/admin/shop/categories/${g.id}`, cat, owner));
  const byCat = as<ProductList>(await api.get('/shop/products?city=bettiah&q=ration'));
  assert.equal(byCat.total, 2, 'renaming a category updates search');

  const city = await prisma.city.findUniqueOrThrow({ where: { slug: 'bettiah' } });
  const flag = (enabled: boolean) =>
    api.put('/admin/modules', { module: 'shop', cityId: city.id, enabled }, owner);
  as(await flag(false));
  assert.equal(await problem(), 'other_city');
  assert.equal((await api.get(`/shop/products/${soap.slug}`)).status, 404);
  as(await flag(true));

  const v = await prisma.vendor.findUniqueOrThrow({ where: { slug: 'raj-kirana-store' } });
  const url = `/admin/shop/vendors/${v.id}/status`;
  as(await api.post(url, { status: 'suspended', reason: 'Complaints' }, owner));
  assert.equal(as<ProductList>(await api.get('/shop/products?city=bettiah')).total, 0);
  assert.equal((await api.post('/vendor/products', body, seller)).status, 403);
  as(await api.get('/vendor/orders?group=open', seller)); // open orders can still be finished
});
