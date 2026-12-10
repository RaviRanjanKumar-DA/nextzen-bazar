import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  breadcrumbJsonLd,
  buildMetadata,
  clip,
  productJsonLd,
  serializeJsonLd,
  siteUrl,
} from './seo.ts';

test('clip: short text kept, long text cut on a word with an ellipsis', () => {
  assert.equal(clip('  hello   world '), 'hello world');
  const long = 'word '.repeat(60);
  const c = clip(long, 50);
  assert.ok(c.length <= 50);
  assert.ok(c.endsWith('word…'));
});

test('buildMetadata: canonical, keywords, Open Graph, Twitter, noindex', () => {
  const m = buildMetadata({
    title: 'About us',
    description: 'About text',
    keywords: 'a, b, a,, c',
    path: '/about',
    locale: 'hi',
  });
  assert.equal(m.title, 'About us');
  assert.deepEqual(m.keywords, ['a', 'b', 'c']);
  assert.deepEqual(m.alternates, { canonical: '/about' });
  assert.equal((m.openGraph as { locale: string }).locale, 'hi_IN');
  assert.equal((m.openGraph as { title: string }).title, 'About us · NextZen Bazar');
  assert.equal((m.twitter as { card: string }).card, 'summary_large_image');
  assert.equal((m.robots as { index: boolean }).index, true);
  const hidden = buildMetadata({ description: 'x', path: '/admin', locale: 'en', noIndex: true });
  assert.equal((hidden.robots as { index: boolean }).index, false);
  assert.equal(hidden.title, undefined);
});

test('JSON-LD: breadcrumb positions, product offer in INR, "<" escaped', () => {
  const b = breadcrumbJsonLd([
    { name: 'Home', path: '/' },
    { name: 'Terms', path: '/legal/terms' },
  ]) as { itemListElement: { position: number; item: string }[] };
  assert.equal(b.itemListElement[1]?.position, 2);
  assert.equal(b.itemListElement[1]?.item, `${siteUrl()}/legal/terms`);
  const p = productJsonLd({ name: 'Tea', description: 'd', path: '/p/tea', priceInr: 99 }) as {
    offers: { price: string; priceCurrency: string };
  };
  assert.deepEqual([p.offers.price, p.offers.priceCurrency], ['99.00', 'INR']);
  const s = serializeJsonLd({ '@type': 'Thing', name: '</script><b>' });
  assert.ok(!s.includes('<'));
  assert.equal(JSON.parse(s)['@graph'][0].name, '</script><b>');
});
