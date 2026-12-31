import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseRupees, productName, readShopParams, shopHref } from './shop-utils.ts';

test('readShopParams drops unknown keys and blanks', () => {
  const p = readShopParams({ q: ' atta ', minRupees: '', sort: ['newest', 'x'], evil: '1' });
  assert.deepEqual(p, { q: 'atta', sort: 'newest' });
});

test('shopHref: changing a filter goes back to page 1, paging keeps filters', () => {
  const p = { q: 'atta', category: 'grocery', page: '3' };
  assert.equal(shopHref(p, { category: undefined }), '/shop?q=atta');
  assert.equal(shopHref(p, { page: '4' }), '/shop?q=atta&category=grocery&page=4');
  assert.equal(shopHref({}, { page: '1' }), '/shop');
});

test('parseRupees', () => {
  assert.equal(parseRupees('₹1,249.5'), 124950);
  assert.equal(parseRupees('19.99'), 1999);
  for (const bad of ['', 'abc', '-5', '1.234']) assert.equal(parseRupees(bad), null);
});

test('productName falls back to the main name', () => {
  assert.equal(productName({ name: 'Atta', nameHi: 'आटा' }, 'hi'), 'आटा');
  assert.equal(productName({ name: 'Atta', nameHi: null }, 'hi'), 'Atta');
});
