import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIRECTORY_LINKS, SERVICE_WORDS, SHOP_WORDS, siteLinks } from './directory-links.js';
import { SERVICE_CATEGORIES } from './services.js';
import { SHOP_CATEGORIES } from './shop.js';

test('every link goes to a product or service page that exists', () => {
  const shop = new Set<string>(SHOP_CATEGORIES.map((c) => c.slug));
  const services = new Set(SERVICE_CATEGORIES.map((c) => c.slug));
  for (const [slug, l] of Object.entries(DIRECTORY_LINKS)) {
    for (const s of l.shop ?? []) assert.ok(shop.has(s), `${slug} → shop ${s}`);
    for (const s of l.services ?? []) assert.ok(services.has(s), `${slug} → service ${s}`);
  }
  assert.deepEqual(new Set(Object.keys(SERVICE_WORDS)), services);
  assert.deepEqual(new Set(Object.keys(SHOP_WORDS)), shop);
  const linked = new Set(Object.values(DIRECTORY_LINKS).flatMap((l) => l.shop ?? []));
  assert.deepEqual(linked, shop, 'every product category is reachable from the directory');
});

test('typed words find the right pages in English and Hindi', () => {
  assert.deepEqual(siteLinks({ q: 'Plumber near me' }).services, ['plumber']);
  assert.deepEqual(siteLinks({ q: 'बिजली मिस्त्री' }).services, ['electrician']);
  assert.deepEqual(siteLinks({ q: 'bike puncture' }).services, ['bike-car-repair']);
  assert.deepEqual(siteLinks({ q: 'मेहंदी' }).services, ['beautician']);
  assert.deepEqual(siteLinks({ q: 'beej' }).shop, ['garden']);
  assert.deepEqual(siteLinks({ q: 'atta' }).shop, ['grocery']);
  assert.deepEqual(siteLinks({ q: 'सब्ज़ी' }).shop, ['fruits-vegetables']);
  assert.deepEqual(siteLinks({ q: 'सब्जी' }).shop, ['fruits-vegetables']); // without the dot
  assert.deepEqual(siteLinks({ q: 'Dr Sharma and school' }), { shop: [], services: [] });
  assert.deepEqual(siteLinks({ category: 'footwear', q: 'plumber' }).shop, ['footwear']);
  assert.deepEqual(siteLinks({}), { shop: [], services: [] });
});
