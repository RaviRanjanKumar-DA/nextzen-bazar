import { resetTestDb, TEST_ADMIN_PHONE } from '../test/test-env';
import 'reflect-metadata';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, test } from 'node:test';
import type { INestApplication } from '@nestjs/common';
import type {
  AddressView,
  AdminServiceCategory,
  BookingPage,
  BookingView,
  ProviderStats,
  ProviderView,
  ServiceCategoryCard,
  ServiceCategoryView,
  ServiceSettings,
  ServiceSlot,
} from '@nextzen/shared';
import { PrismaService } from '../prisma/prisma.service';
import { client } from '../test/http';
import { BookingsService } from './bookings.service';

let app: INestApplication;
let api: ReturnType<typeof client>;
let prisma: PrismaService;
let owner: string;
let ram: string; // electrician
let shyam: string; // electrician + plumber
let cust: string;
let other: string;
let home: AddressView;
let electric: ServiceCategoryView;
let ramId: string;
let shyamId: string;

const as = <T>(r: { status: number; body: unknown }, status = 200): T => {
  assert.equal(r.status, status, JSON.stringify(r.body));
  return r.body as T;
};
const reasonOf = (r: { body: { error?: Record<string, unknown> } }) =>
  (r.body.error?.details as { reason?: string } | undefined)?.reason;
const slots = async (category = 'electrician', minutes = 60) =>
  as<ServiceSlot[]>(
    await api.get(`/services/slots?city=bettiah&category=${category}&minutes=${minutes}`),
  );
/** nth window of the coming days, far enough away to never pass during the test. */
const slot = async (n: number) => (await slots()).slice(-20)[n]!;
const body = (slotStart: string, extra = {}) => ({
  requestId: randomUUID(),
  addressId: home.id,
  category: 'electrician',
  items: [{ serviceId: electric.services[1]!.id, qty: 2 }], // two fans, ₹149 each
  slotStart,
  expectedTotalPaise: 29800,
  ...extra,
});
const book = async (slotStart: string, extra = {}, token = cust) =>
  as<BookingView>(await api.post('/bookings', body(slotStart, extra), token), 201);
const mine = async (id: string) => as<BookingView>(await api.get(`/bookings/${id}`, cust));

before(async () => {
  await resetTestDb();
  const { createApp } = await import('../app.factory');
  app = await createApp();
  await app.listen(0);
  api = client(app, await app.getUrl());
  prisma = app.get(PrismaService);
  owner = (await api.login(TEST_ADMIN_PHONE)).accessToken;
  ram = (await api.login('9876500011')).accessToken;
  shyam = (await api.login('9876500012')).accessToken;
  cust = (await api.login('9876500013')).accessToken;
  other = (await api.login('9876500014')).accessToken;
  home = as(
    await api.post(
      '/addresses',
      {
        name: 'Sita Devi',
        phone: '9876500013',
        line1: 'Ward 5, Naya Bazar',
        city: 'bettiah',
        pincode: '845438',
      },
      cust,
    ),
    201,
  );
});

after(async () => {
  await app?.close();
});

test('worker applies, and works only after the ID check', async () => {
  const cards = as<ServiceCategoryCard[]>(await api.get('/services/categories?city=bettiah'));
  const id = (slug: string) => cards.find((c) => c.slug === slug)!.id;
  assert.equal(cards.find((c) => c.slug === 'electrician')?.fromPaise, 7900);
  electric = as(await api.get('/services/categories/electrician?city=bettiah'));
  assert.deepEqual([electric.workers, electric.services[1]?.pricePaise], [0, 14900]);
  assert.ok(
    (await slots()).every((s) => !s.free),
    'no workers, nothing to book',
  );

  const form = {
    name: 'Ram Prasad',
    phone: '9876500011',
    city: 'bettiah',
    addressLine: 'Station Road, Bettiah',
    pincode: '845438',
    experienceYears: 6,
    categoryIds: [id('electrician')],
  };
  assert.equal((await api.put('/provider', { ...form, city: 'patna' }, ram)).status, 400);
  assert.equal((await api.put('/provider', { ...form, categoryIds: [] }, ram)).status, 400);
  const { provider } = as<{ provider: ProviderView }>(await api.put('/provider', form, ram));
  assert.equal(provider.status, 'pending');
  ramId = provider.id;
  assert.equal((await api.get('/provider/jobs/new', ram)).status, 403);

  const url = `/admin/services/providers/${ramId}/status`;
  assert.equal((await api.post(url, { status: 'approved', idChecked: true }, ram)).status, 403);
  assert.equal((await api.post(url, { status: 'approved' }, owner)).status, 400);
  as(await api.post(url, { status: 'approved', idChecked: true }, owner));
  as(await api.get('/provider/jobs/new', ram));

  // What staff checked can only be changed by staff.
  assert.equal((await api.put('/provider', { ...form, name: 'Someone Else' }, ram)).status, 400);
  const more = { ...form, categoryIds: [id('electrician'), id('plumber')] };
  assert.equal((await api.put('/provider', more, ram)).status, 400);
  as(await api.put('/provider', { ...form, about: 'Wiring and fans' }, ram));

  const second = as<{ provider: ProviderView }>(
    await api.put(
      '/provider',
      { ...form, name: 'Shyam Lal', phone: '9876500012', categoryIds: [id('electrician')] },
      shyam,
    ),
  ).provider;
  shyamId = second.id;
  as(
    await api.post(
      `/admin/services/providers/${shyamId}/status`,
      { status: 'approved', idChecked: true },
      owner,
    ),
  );
  const skilled = as<ProviderView>(
    await api.put(
      `/admin/services/providers/${shyamId}/skills`,
      { categoryIds: more.categoryIds },
      owner,
    ),
  );
  assert.equal(skilled.skills.length, 2);
  assert.ok((await slots()).every((s) => s.free));
  const list = as<BookingPage>(await api.get('/admin/services/providers?q=ram', owner));
  assert.equal(list.total, 1);
});

test('worker photo: customers see it only after our check; staff decide about what they saw', async () => {
  const PNG = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.alloc(64),
  ]);
  const send = async (token = ram, data = PNG) => {
    const res = await fetch(`${await app.getUrl()}/v1/provider/photo`, {
      method: 'POST',
      headers: { 'content-type': 'image/png', authorization: `Bearer ${token}` },
      body: new Uint8Array(data),
    });
    return { status: res.status, body: (await res.json()) as { provider: ProviderView } };
  };
  assert.equal((await send(cust)).status, 404);
  assert.equal((await send(ram, Buffer.from('<svg/>'.repeat(5)))).status, 400);
  const one = as<{ provider: ProviderView }>(await send()).provider;
  assert.deepEqual([!!one.photoId, one.photoChecked], [true, false]);
  const waiting = async () =>
    as<BookingPage>(await api.get('/admin/services/providers?photo=1', owner)).total;
  assert.equal(await waiting(), 1);

  const url = `/admin/services/providers/${ramId}/photo`;
  const two = as<{ provider: ProviderView }>(await send()).provider;
  assert.equal((await api.get(`/files/${one.photoId}`)).status, 404, 'the old one is gone');
  as(await api.post(url, { photoId: two.photoId, ok: true }, ram), 403);
  as(await api.post(url, { photoId: one.photoId, ok: true }, owner), 400);
  const ok = as<ProviderView>(await api.post(url, { photoId: two.photoId, ok: true }, owner));
  assert.deepEqual([ok.photoChecked, await waiting()], [true, 0]);

  const again = as<{ provider: ProviderView }>(await send()).provider;
  assert.equal(again.photoChecked, false, 'every new photo is checked');
  const no = as<ProviderView>(await api.post(url, { photoId: again.photoId, ok: false }, owner));
  assert.equal(no.photoId, null);
  const last = as<{ provider: ProviderView }>(await send()).provider;
  // Seen together with the ID while approving: checked too, but only that photo.
  const status = `/admin/services/providers/${ramId}/status`;
  const approve = async (photoId: string) =>
    as<ProviderView>(
      await api.post(status, { status: 'approved', idChecked: true, photoId }, owner),
    ).photoChecked;
  assert.deepEqual([await approve(two.photoId!), await approve(last.photoId!)], [false, true]);
});

test('booking: right price only, own address, real times, no double booking', async () => {
  const s = (await slot(0)).start;
  const post = (extra: object, token = cust) => api.post('/bookings', body(s, extra), token);
  assert.equal(reasonOf(await post({ expectedTotalPaise: 100 })), 'price_changed');
  assert.equal((await post({}, other)).status, 400, 'not their address');
  assert.equal((await post({ category: 'plumber' })).status, 409, 'service of another kind');
  const odd = new Date(new Date(s).getTime() + 60_000).toISOString();
  assert.equal(reasonOf(await post({ slotStart: odd })), 'slot_taken');
  assert.equal(reasonOf(await post({ slotStart: '2020-01-01T04:30:00.000Z' })), 'slot_taken');

  const same = body(s);
  const tries = await Promise.all([1, 2, 3].map(() => api.post('/bookings', same, cust)));
  const made = tries.map((t) => as<BookingView>(t, 201));
  assert.equal(new Set(made.map((m) => m.id)).size, 1, 'three taps, one booking');
  assert.match(made[0]!.number, /^NS1000\d\d$/);
  assert.deepEqual(
    [made[0]!.status, made[0]!.minutes, made[0]!.finishCode, made[0]!.commissionPaise],
    ['requested', 90, null, null],
  );
  assert.equal((await api.post('/bookings', same, other)).status, 400);
  assert.equal((await api.get(`/bookings/${made[0]!.id}`, other)).status, 404);

  // Two workers: one more fits, even when three people try at once.
  const race = await Promise.all([1, 2, 3].map(() => post({})));
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409, 409]);
  assert.equal((await slot(0)).free, false);
  assert.equal((await slot(1)).free, true);
  for (const r of [...race.filter((x) => x.status === 201), tries[0]!])
    as(await api.post(`/bookings/${String(r.body.id)}/cancel`, { reason: 'Test' }, cust));
  assert.equal((await slot(0)).free, true, 'cancelling frees the time');
});

test('job life: first to accept wins, extra charge makes a new code, finish, rating', async () => {
  const s = (await slot(2)).start;
  const { id } = await book(s, { note: 'Ring the bell' });
  const open = as<BookingView[]>(await api.get('/provider/jobs/new', ram));
  assert.equal(open.length, 1);
  assert.deepEqual(
    [open[0]!.visit.name, open[0]!.visit.phone, open[0]!.visit.address],
    ['Sita', '', ''],
    'no phone or address before accepting',
  );
  const both = await Promise.all(
    [ram, shyam].map((t) => api.post(`/provider/jobs/${id}/accept`, {}, t)),
  );
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  const won = both[0]!.status === 200 ? ram : shyam;
  const lost = won === ram ? shyam : ram;
  const move = (b: object, t = won) => api.post(`/provider/jobs/${id}/status`, b, t);

  let b = await mine(id);
  assert.equal(b.status, 'assigned');
  assert.match(b.worker!.phone!, /^\+9198765000/);
  if (b.worker!.id === ramId) assert.ok(b.worker!.photoId, 'they see who comes');
  else assert.equal(b.worker!.photoId, null);
  assert.equal((await move({ status: 'on_the_way' }, lost)).status, 404);
  assert.equal((await move({ status: 'in_progress' })).status, 409, 'must set off first');
  assert.match(as<BookingView>(await move({ status: 'on_the_way' })).visit.address, /Naya Bazar/);
  assert.equal((await api.post(`/bookings/${id}/cancel`, { reason: 'Late' }, cust)).status, 409);
  const extraUrl = `/provider/jobs/${id}/extra`;
  const extra = { extraPaise: 12000, extraNote: 'New regulator' };
  assert.equal((await api.put(extraUrl, extra, won)).status, 409, 'not before the work starts');
  as(await move({ status: 'in_progress' }));

  const first = (await mine(id)).finishCode!;
  assert.match(first, /^\d{4}$/);
  assert.equal((await api.put(extraUrl, { extraPaise: 100 }, won)).status, 400, 'needs a note');
  const w = as<BookingView>(await api.put(extraUrl, extra, won));
  assert.deepEqual([w.totalPaise, w.finishCode, w.commissionPaise], [41800, null, 2980]);
  b = await mine(id);
  assert.deepEqual([b.totalPaise, b.extraNote], [41800, 'New regulator']);
  const wrong = b.finishCode === '0000' ? '1111' : '0000';
  assert.equal((await move({ status: 'completed', code: wrong })).status, 400);
  const review = `/bookings/${id}/review`;
  assert.equal((await api.post(review, { rating: 5 }, cust)).status, 400, 'not finished');
  const done = as<BookingView>(await move({ status: 'completed', code: b.finishCode! }));
  assert.deepEqual([done.paymentStatus, done.visit.address], ['paid', '']);
  assert.match(done.visit.phone, /^•+0013$/);

  as(await api.post(review, { rating: 4, comment: 'समय पर आए' }, cust), 201);
  assert.equal((await api.post(review, { rating: 1 }, cust)).status, 409);
  const cat = as<ServiceCategoryView>(
    await api.get('/services/categories/electrician?city=bettiah'),
  );
  assert.deepEqual([cat.rating, cat.reviews[0]?.comment], [4, 'समय पर आए']);
  const st = as<ProviderStats>(await api.get('/provider/stats', won));
  assert.deepEqual([st.doneToday, st.earnedTodayPaise, st.upcoming], [1, 41800 - 2980, 0]);
});

test('finish code: five misses lock it, then only staff can finish', async () => {
  const { id } = await book((await slot(3)).start);
  as(await api.post(`/provider/jobs/${id}/accept`, {}, ram));
  const move = (b: object) => api.post(`/provider/jobs/${id}/status`, b, ram);
  as(await move({ status: 'on_the_way' }));
  as(await move({ status: 'in_progress' }));
  const code = (await mine(id)).finishCode!;
  const wrong = code === '0000' ? '1111' : '0000';
  await Promise.all([1, 2, 3, 4, 5].map(() => move({ status: 'completed', code: wrong })));
  assert.match(String((await move({ status: 'completed', code })).body.error?.message), /Too many/);
  const url = `/admin/services/bookings/${id}/status`;
  const b = { status: 'completed', reason: 'Customer confirmed on phone' };
  assert.equal((await api.post(url, b, ram)).status, 403);
  assert.equal(as<BookingView>(await api.post(url, b, owner)).status, 'completed');
});

test('one worker, one job at a time; giving back, moving and staff assigning', async () => {
  const s = (await slot(5)).start;
  const a = await book(s);
  const b = await book(s);
  as(await api.post(`/provider/jobs/${a.id}/accept`, {}, ram));
  assert.equal((await api.post(`/provider/jobs/${b.id}/accept`, {}, ram)).status, 409);
  assert.equal(as<BookingView[]>(await api.get('/provider/jobs/new', ram)).length, 0);

  // Staff see free workers only, and cannot force a clash.
  const url = `/admin/services/bookings/${b.id}`;
  const free = as<{ id: string }[]>(await api.get(`${url}/workers`, owner));
  assert.deepEqual(
    free.map((w) => w.id),
    [shyamId],
  );
  const give = (providerId: string) =>
    api.post(`${url}/status`, { status: 'assigned', providerId }, owner);
  assert.equal((await give(ramId)).status, 409);
  as(await give(shyamId));

  // Given back: open to everyone again, and no longer visible to the one who gave it back.
  const back = { status: 'requested', reason: 'Bike broke down' };
  as(await api.post(`/provider/jobs/${b.id}/status`, back, shyam));
  assert.deepEqual([(await mine(b.id)).status, (await mine(b.id)).worker], ['requested', null]);
  assert.equal(as<BookingPage>(await api.get('/provider/jobs?group=open', shyam)).total, 0);
  as(await give(shyamId));

  // A new time: allowed when someone is free then, and the job goes back to all workers.
  const later = (await slot(6)).start;
  const moveTo = (id: string, slotStart: string, t = cust) =>
    api.post(`/bookings/${id}/reschedule`, { slotStart }, t);
  assert.equal((await moveTo(b.id, later, other)).status, 404);
  const moved = as<BookingView>(await moveTo(b.id, later));
  assert.deepEqual([moved.status, moved.slotStart, moved.worker], ['requested', later, null]);

  // Offline workers get no new jobs and add no free time.
  as(await api.put('/provider/online', { isOnline: false }, shyam));
  assert.equal(as<BookingView[]>(await api.get('/provider/jobs/new', shyam)).length, 0);
  assert.equal((await slot(6)).free, false);
  assert.equal(reasonOf(await moveTo(a.id, later)), 'slot_taken');
  as(await api.put('/provider/online', { isOnline: true }, shyam));

  // Suspending takes the visits back.
  const st = `/admin/services/providers/${ramId}/status`;
  as(await api.post(st, { status: 'suspended', reason: 'Complaint' }, owner));
  assert.equal((await mine(a.id)).status, 'requested');
  assert.equal((await api.get('/provider/jobs', ram)).status, 403);
  as(await api.post(st, { status: 'approved', idChecked: true }, owner));
  for (const x of [a, b]) as(await api.post(`/bookings/${x.id}/cancel`, { reason: 'Test' }, cust));
});

test('nobody took it: ended by itself, nothing to pay; waiting bookings are limited', async () => {
  const lone = await book((await slot(7)).start);
  const bookings = app.get(BookingsService);
  assert.equal(await bookings.sweep(), 0);
  const past = new Date(Date.now() - 61 * 60_000);
  await prisma.booking.update({
    where: { id: lone.id },
    data: { slotStart: past, slotEnd: new Date(past.getTime() + 7_200_000) },
  });
  assert.equal(await bookings.sweep(), 1);
  const b = await mine(lone.id);
  assert.deepEqual([b.status, b.statusReason, b.paymentStatus], ['cancelled', 'no_worker', 'void']);

  const made: BookingView[] = [];
  for (const n of [8, 9, 10, 11, 12]) made.push(await book((await slot(n)).start));
  assert.equal((await api.post('/bookings', body((await slot(13)).start), cust)).status, 400);
  for (const m of made) as(await api.post(`/bookings/${m.id}/cancel`, { reason: 'Test' }, cust));
});

test('staff change prices and hours; module off stops booking', async () => {
  const cats = as<AdminServiceCategory[]>(await api.get('/admin/services/catalog', owner));
  const c = cats.find((x) => x.slug === 'electrician')!;
  const fan = c.services[1]!;
  const { id, ...edit } = fan;
  assert.equal((await api.put(`/admin/services/items/${id}`, edit, cust)).status, 403);
  const input = { ...edit, detailsEn: fan.detailsEn ?? '', detailsHi: fan.detailsHi ?? '' };
  as(await api.put(`/admin/services/items/${id}`, { ...input, pricePaise: 17500 }, owner));
  const old = await api.post('/bookings', body((await slot(14)).start), cust);
  assert.equal(reasonOf(old), 'price_changed');
  as(await api.post('/admin/services/items', { ...input, nameEn: 'Doorbell' }, owner), 201);

  const set = as<ServiceSettings>(await api.get('/admin/services/settings', owner));
  assert.equal(
    (await api.put('/admin/services/settings', { ...set, closeHour: 9 }, owner)).status,
    400,
  );
  as(await api.put('/admin/services/settings', { ...set, openHour: 10, closeHour: 14 }, owner));
  const hours = new Set((await slots()).map((x) => new Date(x.start).getUTCHours()));
  assert.deepEqual([...hours].sort(), [4, 6], '10:00 and 12:00 IST');
  as(await api.put('/admin/services/settings', set, owner));

  const city = await prisma.city.findUniqueOrThrow({ where: { slug: 'bettiah' } });
  const flag = (enabled: boolean) =>
    api.put('/admin/modules', { module: 'home_services', cityId: city.id, enabled }, owner);
  const free = (await slot(15)).start;
  as(await flag(false));
  assert.deepEqual(as(await api.get('/services/categories?city=bettiah')), []);
  assert.equal(
    (await api.post('/bookings', body(free, { expectedTotalPaise: 35000 }), cust)).status,
    400,
  );
  as(await flag(true));
});
