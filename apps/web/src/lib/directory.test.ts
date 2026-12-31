import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addressLine,
  directionsUrl,
  directoryHref,
  isListingId,
  parseSearch,
} from './directory.ts';

test('directoryHref: category in the path, the rest in the query, page 1 left out', () => {
  assert.equal(directoryHref('bettiah'), '/city/bettiah');
  assert.equal(
    directoryHref('bettiah', { category: 'hotels', area: 'Lal Bazar', page: 1 }),
    '/city/bettiah/hotels?area=Lal+Bazar',
  );
  assert.equal(directoryHref('motihari', { q: 'dawa', page: 2 }), '/city/motihari?q=dawa&page=2');
});

test('parseSearch: bad pages become 1, repeated values use the first', () => {
  assert.equal(parseSearch({ page: '-3' }).page, 1);
  assert.equal(parseSearch({ page: 'x' }).page, 1);
  assert.equal(parseSearch({ q: [' bank ', 'atm'] }).q, 'bank');
});

test('listing ids are told apart from category names', () => {
  assert.equal(isListingId('0b0f0a52-6f0e-4c59-9d6b-0a8f4c1f7a11'), true);
  assert.equal(isListingId('medical-shops'), false);
});

test('addressLine does not repeat the area', () => {
  const base = { areaEn: 'Lal Bazar', areaHi: 'लाल बाज़ार', pincode: '845438' };
  const line = (address: string | null) =>
    addressLine({ ...base, address } as Parameters<typeof addressLine>[0], 'en');
  assert.equal(line('Main Rd, Lal Bazar'), 'Main Rd, Lal Bazar, 845438');
  assert.equal(line('Lal Bazar 845438'), 'Lal Bazar 845438');
  assert.equal(line(null), 'Lal Bazar, 845438');
});

test('directions use the location, or name and address when there is none', () => {
  const place = { name: 'A & B Store', address: 'Lal Bazar' };
  assert.match(directionsUrl({ ...place, lat: 26.8, lng: 84.5 }, 'Bettiah'), /=26\.8%2C84\.5$/);
  assert.match(
    directionsUrl({ ...place, lat: null, lng: null }, 'Bettiah'),
    /=A%20%26%20B%20Store/,
  );
});
